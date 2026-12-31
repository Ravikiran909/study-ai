import { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { Flag, Heart, MessageCircle, Plus, Trash2, Users } from 'lucide-react';
import { db, handleFirestoreError, isSafeHttpUrl, OperationType } from '../lib/firebase';
import { DEFAULT_SUBJECTS } from '../lib/catalog';
import { recordLearningActivity } from '../lib/activity';
import type { CommunityPost, PostComment, StudyGroup, UserProfile } from '../lib/types';

export function CommunityView({ profile }: { profile: UserProfile }) {
  const [groups, setGroups] = useState<StudyGroup[]>([]);
  const [joinedIds, setJoinedIds] = useState<Set<string>>(new Set());
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [selectedGroupId, setSelectedGroupId] = useState<string>('all');

  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupSubject, setGroupSubject] = useState(DEFAULT_SUBJECTS[0]);
  const [groupDesc, setGroupDesc] = useState('');
  const [groupPrivate, setGroupPrivate] = useState(false);

  const [postTitle, setPostTitle] = useState('');
  const [postSubject, setPostSubject] = useState(DEFAULT_SUBJECTS[0]);
  const [postType, setPostType] = useState<CommunityPost['postType']>('question');
  const [postContent, setPostContent] = useState('');
  const [postUrl, setPostUrl] = useState('');

  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [comments, setComments] = useState<Record<string, PostComment[]>>({});
  const [commentText, setCommentText] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [grpSnap, memSnap, postSnap, likeSnap] = await Promise.all([
          getDocs(query(collection(db, 'studyGroups'), where('isPrivate', '==', false), limit(30))),
          getDocs(query(collection(db, 'groupMembers'), where('userId', '==', profile.uid), limit(30))),
          getDocs(query(collection(db, 'communityPosts'), where('status', '==', 'active'), limit(40))),
          getDocs(query(collection(db, 'postLikes'), where('userId', '==', profile.uid), limit(60))),
        ]);
        if (!active) return;
        setGroups(grpSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudyGroup, 'id'>) })));
        setJoinedIds(new Set(memSnap.docs.map((d) => d.data().groupId as string)));
        setPosts(postSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityPost, 'id'>) })));
        setLikedIds(new Set(likeSnap.docs.map((d) => d.data().postId as string)));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'community');
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [profile.uid]);

  async function createGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!groupName.trim()) return;
    try {
      const ref = await addDoc(collection(db, 'studyGroups'), {
        name: groupName.trim().slice(0, 120),
        subject: groupSubject,
        description: groupDesc.trim().slice(0, 600),
        isPrivate: groupPrivate,
        createdBy: profile.uid,
        creatorName: profile.displayName.slice(0, 100),
        memberCount: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'groupMembers', `${ref.id}_${profile.uid}`), {
        groupId: ref.id,
        userId: profile.uid,
        displayName: profile.displayName.slice(0, 100),
        createdAt: serverTimestamp(),
      });
      setGroups((prev) => [
        { id: ref.id, name: groupName.trim(), subject: groupSubject, description: groupDesc.trim(), isPrivate: groupPrivate, createdBy: profile.uid, creatorName: profile.displayName, memberCount: 1 },
        ...prev,
      ]);
      setJoinedIds((prev) => new Set([...prev, ref.id]));
      setGroupName('');
      setGroupDesc('');
      setNewGroupOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'studyGroups');
    }
  }

  async function toggleGroupJoin(group: StudyGroup) {
    const memberRef = doc(db, 'groupMembers', `${group.id}_${profile.uid}`);
    const groupRef = doc(db, 'studyGroups', group.id);
    const isMember = joinedIds.has(group.id);
    try {
      if (isMember) {
        await deleteDoc(memberRef);
        await updateDoc(groupRef, { memberCount: increment(-1), updatedAt: serverTimestamp() });
        setJoinedIds((prev) => {
          const next = new Set(prev);
          next.delete(group.id);
          return next;
        });
        setGroups((prev) => prev.map((g) => (g.id === group.id ? { ...g, memberCount: Math.max(0, g.memberCount - 1) } : g)));
      } else {
        await setDoc(memberRef, {
          groupId: group.id,
          userId: profile.uid,
          displayName: profile.displayName.slice(0, 100),
          createdAt: serverTimestamp(),
        });
        await updateDoc(groupRef, { memberCount: increment(1), updatedAt: serverTimestamp() });
        setJoinedIds((prev) => new Set([...prev, group.id]));
        setGroups((prev) => prev.map((g) => (g.id === group.id ? { ...g, memberCount: g.memberCount + 1 } : g)));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `groupMembers/${group.id}`);
    }
  }

  async function createPost(e: React.FormEvent) {
    e.preventDefault();
    if (!postTitle.trim() || !postContent.trim()) return;
    const cleanUrl = postUrl.trim() && isSafeHttpUrl(postUrl.trim()) ? postUrl.trim().slice(0, 500) : '';
    try {
      const payload: Record<string, unknown> = {
        authorId: profile.uid,
        authorName: profile.displayName.slice(0, 100),
        subject: postSubject,
        postType,
        title: postTitle.trim().slice(0, 180),
        content: postContent.trim().slice(0, 4000),
        likeCount: 0,
        commentCount: 0,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (selectedGroupId !== 'all') payload.groupId = selectedGroupId;
      if (cleanUrl) payload.resourceUrl = cleanUrl;

      const ref = await addDoc(collection(db, 'communityPosts'), payload);
      setPosts((prev) => [
        {
          id: ref.id,
          groupId: selectedGroupId !== 'all' ? selectedGroupId : undefined,
          authorId: profile.uid,
          authorName: profile.displayName,
          subject: postSubject,
          postType,
          title: postTitle.trim(),
          content: postContent.trim(),
          resourceUrl: cleanUrl || undefined,
          likeCount: 0,
          commentCount: 0,
          status: 'active',
        },
        ...prev,
      ]);
      setPostTitle('');
      setPostContent('');
      setPostUrl('');
      await recordLearningActivity({
        uid: profile.uid,
        module: 'Community',
        action: `Shared ${postType}: ${postTitle.trim().slice(0, 50)}`,
        subject: postSubject,
        durationMinutes: 5,
        pointsEarned: 10,
      });
      setNotice('Post published to the study community (+10 pts).');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'communityPosts');
    }
  }

  async function toggleLike(post: CommunityPost) {
    const already = likedIds.has(post.id);
    const batch = writeBatch(db);
    const likeRef = doc(db, 'postLikes', `${post.id}_${profile.uid}`);
    const postRef = doc(db, 'communityPosts', post.id);
    if (already) {
      batch.delete(likeRef);
      batch.update(postRef, { likeCount: increment(-1), updatedAt: serverTimestamp() });
    } else {
      batch.set(likeRef, { postId: post.id, userId: profile.uid, createdAt: serverTimestamp() });
      batch.update(postRef, { likeCount: increment(1), updatedAt: serverTimestamp() });
    }
    try {
      await batch.commit();
      setLikedIds((prev) => {
        const next = new Set(prev);
        already ? next.delete(post.id) : next.add(post.id);
        return next;
      });
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, likeCount: Math.max(0, p.likeCount + (already ? -1 : 1)) } : p))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `communityPosts/${post.id}`);
    }
  }

  async function openComments(postId: string) {
    if (openCommentsId === postId) {
      setOpenCommentsId(null);
      return;
    }
    setOpenCommentsId(postId);
    try {
      const snap = await getDocs(query(collection(db, 'comments'), where('postId', '==', postId), limit(30)));
      setComments((prev) => ({
        ...prev,
        [postId]: snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostComment, 'id'>) })),
      }));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'comments');
    }
  }

  async function submitComment(postId: string) {
    if (!commentText.trim()) return;
    try {
      const batch = writeBatch(db);
      const commentRef = doc(collection(db, 'comments'));
      batch.set(commentRef, {
        postId,
        authorId: profile.uid,
        authorName: profile.displayName.slice(0, 100),
        content: commentText.trim().slice(0, 1500),
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'communityPosts', postId), {
        commentCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setComments((prev) => ({
        ...prev,
        [postId]: [
          ...(prev[postId] || []),
          { id: commentRef.id, postId, authorId: profile.uid, authorName: profile.displayName, content: commentText.trim() },
        ],
      }));
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, commentCount: p.commentCount + 1 } : p)));
      setCommentText('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'comments');
    }
  }

  async function reportPost(post: CommunityPost) {
    try {
      await addDoc(collection(db, 'contentReports'), {
        postId: post.id,
        postTitle: post.title.slice(0, 180),
        reporterId: profile.uid,
        reason: 'Reported by community member for moderation review.',
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'communityPosts', post.id), {
        status: 'flagged',
        updatedAt: serverTimestamp(),
      });
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
      setNotice('Post flagged and sent to the admin moderation queue.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'contentReports');
    }
  }

  async function deleteOwnPost(postId: string) {
    try {
      await deleteDoc(doc(db, 'communityPosts', postId));
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `communityPosts/${postId}`);
    }
  }

  const visiblePosts =
    selectedGroupId === 'all' ? posts : posts.filter((p) => p.groupId === selectedGroupId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Study Community</h1>
          <p className="text-sm text-slate-600">
            Collaborate in subject-based groups, share study notes, ask questions, and discuss coding problems.
          </p>
        </div>
        <button
          onClick={() => setNewGroupOpen((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-900 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Study Group
        </button>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">{notice}</div>
      )}

      {newGroupOpen && (
        <form onSubmit={createGroup} className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <input value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="Group name" required className="h-9 px-3 rounded-lg border border-slate-200 text-sm" />
          <select value={groupSubject} onChange={(e) => setGroupSubject(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-sm">
            {DEFAULT_SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <input value={groupDesc} onChange={(e) => setGroupDesc(e.target.value)} placeholder="Short focus description" className="h-9 px-3 rounded-lg border border-slate-200 text-sm" />
          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-600 flex items-center gap-1.5 whitespace-nowrap">
              <input type="checkbox" checked={groupPrivate} onChange={(e) => setGroupPrivate(e.target.checked)} />
              Private
            </label>
            <button type="submit" className="flex-1 h-9 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium">Create</button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Groups sidebar */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Study Groups</h2>
              <button onClick={() => setSelectedGroupId('all')} className={`text-xs font-medium ${selectedGroupId === 'all' ? 'text-blue-600' : 'text-slate-500 hover:text-slate-900'}`}>
                All posts
              </button>
            </div>
            {groups.length === 0 ? (
              <p className="text-xs text-slate-500">No public study groups yet. Create the first one above.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {groups.map((g) => {
                  const joined = joinedIds.has(g.id);
                  return (
                    <div key={g.id} className="py-3 flex items-start justify-between gap-3">
                      <button onClick={() => setSelectedGroupId(g.id)} className="text-left min-w-0">
                        <p className={`text-sm font-medium truncate ${selectedGroupId === g.id ? 'text-blue-700' : 'text-slate-900'}`}>{g.name}</p>
                        <p className="text-xs text-slate-500 tabular-nums">{g.subject} · {g.memberCount} members</p>
                      </button>
                      <button
                        onClick={() => toggleGroupJoin(g)}
                        className={`text-xs font-medium px-2.5 py-1 rounded-md shrink-0 ${joined ? 'bg-slate-100 text-slate-700' : 'bg-blue-50 text-blue-700 hover:bg-blue-100'}`}
                      >
                        {joined ? 'Joined' : 'Join'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Main Feed */}
        <section className="lg:col-span-8 space-y-5">
          <form onSubmit={createPost} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Share a question, note, or resource</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input value={postTitle} onChange={(e) => setPostTitle(e.target.value)} placeholder="Clear title" required className="sm:col-span-2 h-9 px-3 rounded-lg border border-slate-200 text-sm" />
              <select value={postType} onChange={(e) => setPostType(e.target.value as CommunityPost['postType'])} className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-sm">
                <option value="question">Question</option>
                <option value="note">Study Note</option>
                <option value="coding">Coding Help</option>
                <option value="resource">Resource Link</option>
              </select>
            </div>
            <textarea value={postContent} onChange={(e) => setPostContent(e.target.value)} rows={3} placeholder="Explain your question or share helpful takeaways..." required className="w-full p-3 rounded-lg border border-slate-200 text-sm" />
            <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
              <div className="flex flex-1 gap-2">
                <select value={postSubject} onChange={(e) => setPostSubject(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs">
                  {DEFAULT_SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <input value={postUrl} onChange={(e) => setPostUrl(e.target.value)} placeholder="Optional HTTPS resource URL" className="flex-1 h-9 px-3 rounded-lg border border-slate-200 text-xs" />
              </div>
              <button type="submit" className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium whitespace-nowrap">Publish Post</button>
            </div>
          </form>

          {visiblePosts.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
              <Users className="w-6 h-6 text-slate-400 mx-auto" />
              <p className="text-sm font-medium text-slate-800">No discussions yet</p>
              <p className="text-xs text-slate-500">Start the conversation by posting a question or sharing study notes above.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {visiblePosts.map((post) => {
                const liked = likedIds.has(post.id);
                const isAuthorOrAdmin = post.authorId === profile.uid || profile.role === 'admin';
                return (
                  <article key={post.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-slate-500">{post.authorName} · {post.subject} · {post.postType}</p>
                        <h3 className="text-base font-semibold text-slate-900 mt-1">{post.title}</h3>
                      </div>
                      <div className="flex items-center gap-1">
                        {isAuthorOrAdmin && (
                          <button aria-label="Delete post" onClick={() => deleteOwnPost(post.id)} className="p-1.5 text-slate-400 hover:text-red-600">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                        {post.authorId !== profile.uid && (
                          <button aria-label="Report post" onClick={() => reportPost(post)} className="p-1.5 text-slate-400 hover:text-amber-600" title="Report for moderation">
                            <Flag className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">{post.content}</p>
                    {post.resourceUrl && isSafeHttpUrl(post.resourceUrl) && (
                      <a href={post.resourceUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-blue-600 hover:underline inline-block">
                        Open shared resource →
                      </a>
                    )}

                    <div className="flex items-center gap-5 pt-2 border-t border-slate-100 text-xs text-slate-600">
                      <button onClick={() => toggleLike(post)} className={`inline-flex items-center gap-1.5 font-medium ${liked ? 'text-rose-600' : 'hover:text-slate-900'}`}>
                        <Heart className={`w-4 h-4 ${liked ? 'fill-rose-600' : ''}`} />
                        <span className="tabular-nums">{post.likeCount}</span>
                      </button>
                      <button onClick={() => openComments(post.id)} className="inline-flex items-center gap-1.5 font-medium hover:text-slate-900">
                        <MessageCircle className="w-4 h-4" />
                        <span className="tabular-nums">{post.commentCount} Comments</span>
                      </button>
                    </div>

                    {openCommentsId === post.id && (
                      <div className="pt-3 border-t border-slate-100 space-y-3">
                        {(comments[post.id] || []).map((c) => (
                          <div key={c.id} className="bg-slate-50 rounded-lg px-3.5 py-2.5 text-xs">
                            <span className="font-semibold text-slate-900">{c.authorName}: </span>
                            <span className="text-slate-700">{c.content}</span>
                          </div>
                        ))}
                        <div className="flex gap-2">
                          <input
                            value={commentText}
                            onChange={(e) => setCommentText(e.target.value)}
                            placeholder="Write a reply..."
                            className="flex-1 h-8 px-3 rounded-lg border border-slate-200 text-xs"
                          />
                          <button onClick={() => submitComment(post.id)} className="h-8 px-3 rounded-lg bg-slate-900 text-white text-xs font-medium">Reply</button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
