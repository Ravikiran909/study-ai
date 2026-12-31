export type UserRole = 'student' | 'teacher' | 'admin';
export type EducationLevel = 'school' | 'college' | 'engineering' | 'educator';
export type EducationCategory =
  | 'school_10'
  | 'puc_11'
  | 'puc_12'
  | 'diploma'
  | 'undergraduate'
  | 'engineering';

export type ModuleId =
  | 'dashboard'
  | 'tutor'
  | 'notes'
  | 'exams'
  | 'coding'
  | 'planner'
  | 'career'
  | 'community'
  | 'classroom'
  | 'labs'
  | 'language'
  | 'analytics'
  | 'gamification'
  | 'profile'
  | 'admin';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string;
  role: UserRole;
  educationLevel: EducationLevel;
  educationCategory?: EducationCategory;
  boardOrUniversity?: string;
  courseName?: string;
  branch?: string;
  academicYear?: string;
  semester?: string;
  onboardingComplete?: boolean;
  dailyGoalMinutes: number;
  subjects?: string[];
  interests?: string[];
  bio?: string;
  points: number;
  streak: number;
  lastActiveDate?: string;
  completedLessons: number;
  badges?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublicProfile {
  uid: string;
  displayName: string;
  educationLevel: EducationLevel;
  role: UserRole;
  points: number;
  streak: number;
  completedLessons: number;
  badgeCount: number;
  isPublic: boolean;
  updatedAt?: unknown;
}

export interface SubjectItem {
  id: string;
  name: string;
  code: string;
  category: string;
  level: 'school' | 'college' | 'engineering' | 'all';
  description: string;
  isActive: boolean;
  createdBy: string;
}

export interface CourseItem {
  id: string;
  title: string;
  subjectName: string;
  category: string;
  level: 'school' | 'college' | 'engineering' | 'all';
  instructorName: string;
  instructorBio?: string;
  description: string;
  videoUrl?: string;
  resourceUrl?: string;
  imageKey?: string;
  lessonCount: number;
  durationMinutes: number;
  isPublished: boolean;
  createdBy: string;
}

export interface EnrollmentItem {
  id: string;
  userId: string;
  courseId: string;
  courseTitle: string;
  subjectName: string;
  progressPercent: number;
  completedLessons: number;
  totalLessons: number;
  status: 'enrolled' | 'completed';
}

export type AiProviderId = 'gemini' | 'openai' | 'anthropic' | 'deepseek';
export type AiModelCapability = 'reasoning' | 'coding' | 'math' | 'long_context' | 'fast' | 'general';
export type ResponseLength = 'quick' | 'standard' | 'detailed' | 'expert';
export type TutorEducationLevel = 'school' | 'diploma' | 'undergraduate' | 'engineering' | 'postgraduate' | 'research';
export type KnowledgeLevel = 'beginner' | 'intermediate' | 'advanced';
export type LearningToolId =
  | 'eli_beginner'
  | 'real_life_examples'
  | 'study_notes'
  | 'mcqs'
  | 'flashcards'
  | 'practice_questions'
  | 'compare_concepts'
  | 'mind_map'
  | 'revision_plan'
  | 'translate'
  | 'assignment_outline'
  | 'research_explainer';

export interface PublicModelInfo {
  id: string;
  provider: AiProviderId;
  providerLabel: string;
  name: string;
  description: string;
  capabilities: AiModelCapability[];
  maxOutputTokens: number;
  available: boolean;
  statusNote: string;
}

export interface ProviderStatus {
  id: AiProviderId;
  label: string;
  envVar: string;
  configured: boolean;
  modelCount: number;
}

export interface AiUsageStats {
  totalRequests: number;
  totalEstimatedTokens: number;
  errors: number;
  byProvider: Record<string, number>;
  byModel: Record<string, number>;
  lastRequestAt: string | null;
}

export interface TutorDocChunk {
  index: number;
  text: string;
}

export interface ActiveTutorDocument {
  fileName: string;
  fileType: 'pdf' | 'docx' | 'txt';
  pageCount: number;
  wordCount: number;
  chunks: TutorDocChunk[];
  preview: string;
}

export interface TutorDocumentRecord {
  id: string;
  userId: string;
  fileName: string;
  fileType: 'pdf' | 'docx' | 'txt';
  wordCount: number;
  pageCount: number;
  chunkCount: number;
  createdAt?: { toDate?: () => Date } | Date;
}

export interface SavedAnswer {
  id: string;
  userId: string;
  title: string;
  subject: string;
  provider: string;
  modelName: string;
  responseLength: ResponseLength;
  prompt: string;
  content: string;
  createdAt?: { toDate?: () => Date } | Date;
}

export interface TutorMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  provider?: string;
  providerLabel?: string;
  modelId?: string;
  modelName?: string;
  routingReason?: string;
  responseLength?: ResponseLength;
  citedSections?: { fileName: string; section: number }[];
}

export interface TutorSession {
  id: string;
  userId: string;
  title: string;
  subject: string;
  educationLevel: string;
  knowledgeLevel?: KnowledgeLevel;
  responseLength?: ResponseLength;
  language: string;
  provider?: string;
  modelId?: string;
  modelName?: string;
  attachedDocName?: string;
  messageCount: number;
  lastMessage?: string;
  messages: TutorMessage[];
  updatedAt?: { toDate?: () => Date } | Date;
}

export interface StudyNote {
  id: string;
  userId: string;
  title: string;
  sourceFileName: string;
  subject: string;
  summary: string;
  revisionNotes: string;
  definitions: { term: string; definition: string }[];
  flashcards: { front: string; back: string }[];
  importantQuestions: { question: string; guidance: string }[];
  wordCount: number;
  createdAt?: { toDate?: () => Date } | Date;
}

export interface McqQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface QuizAttempt {
  id: string;
  userId: string;
  subject: string;
  topic: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  mode: 'practice' | 'timed_mock' | 'coding_quiz' | 'language_quiz';
  totalQuestions: number;
  correctAnswers: number;
  scorePercent: number;
  durationSeconds: number;
  createdAt?: { toDate?: () => Date } | Date;
}

export type CodingLang = 'c' | 'cpp' | 'java' | 'python' | 'javascript' | 'html' | 'css' | 'sql';

export interface CodingProgress {
  id: string;
  userId: string;
  language: CodingLang;
  savedCode: string;
  completedChallenges: string[];
  quizzesPassed: number;
  lastTopic: string;
}

export interface StudyTask {
  id: string;
  userId: string;
  title: string;
  subject: string;
  dueDate: string;
  startTime?: string;
  durationMinutes: number;
  priority: 'low' | 'medium' | 'high';
  status: 'pending' | 'in_progress' | 'completed';
  notes?: string;
}

export interface CareerAssessment {
  id: string;
  userId: string;
  targetRole: string;
  educationLevel: string;
  interests: string[];
  currentSkills: string[];
  roadmapMarkdown: string;
  createdAt?: { toDate?: () => Date } | Date;
}

export interface StudyGroup {
  id: string;
  name: string;
  subject: string;
  description: string;
  isPrivate: boolean;
  createdBy: string;
  creatorName: string;
  memberCount: number;
}

export interface CommunityPost {
  id: string;
  groupId?: string;
  authorId: string;
  authorName: string;
  subject: string;
  postType: 'question' | 'note' | 'coding' | 'resource';
  title: string;
  content: string;
  resourceUrl?: string;
  likeCount: number;
  commentCount: number;
  status: 'active' | 'flagged' | 'removed';
  createdAt?: { toDate?: () => Date } | Date;
}

export interface PostComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt?: { toDate?: () => Date } | Date;
}

export interface ContentReport {
  id: string;
  postId: string;
  postTitle: string;
  reporterId: string;
  reason: string;
  status: 'open' | 'reviewed' | 'dismissed';
  createdAt?: { toDate?: () => Date } | Date;
}

export interface LearningActivity {
  id: string;
  userId: string;
  module: string;
  action: string;
  subject: string;
  durationMinutes: number;
  pointsEarned: number;
  scorePercent?: number;
  createdAt?: { toDate?: () => Date } | Date;
}

export interface LanguageProgress {
  id: string;
  userId: string;
  category: 'grammar' | 'vocabulary' | 'sentences' | 'reading' | 'writing';
  nativeLanguage: string;
  scorePercent: number;
  exerciseTitle: string;
  createdAt?: { toDate?: () => Date } | Date;
}

export interface AcademicBoard {
  id: string;
  name: string;
  kind: 'board' | 'university';
  region: string;
  description: string;
  isActive: boolean;
  createdBy: string;
  createdAt?: { toDate?: () => Date } | Date;
  updatedAt?: { toDate?: () => Date } | Date;
}

export interface AcademicCourse {
  id: string;
  category: EducationCategory;
  name: string;
  branch?: string;
  boardOrUniversity: string;
  durationYears: number;
  semesters: number;
  description: string;
  isActive: boolean;
  createdBy: string;
  createdAt?: { toDate?: () => Date } | Date;
  updatedAt?: { toDate?: () => Date } | Date;
}

export interface SyllabusDocument {
  id: string;
  title: string;
  category: EducationCategory;
  boardOrUniversity: string;
  courseName: string;
  branch?: string;
  semester: string;
  subjectName: string;
  fileName: string;
  extractedText: string;
  topicsSummary: string;
  isVerified: boolean;
  uploadedBy: string;
  uploaderName: string;
  createdAt?: { toDate?: () => Date } | Date;
  updatedAt?: { toDate?: () => Date } | Date;
}

export interface QuestionPaper {
  id: string;
  title: string;
  category: EducationCategory;
  boardOrUniversity: string;
  courseName: string;
  subjectName: string;
  semester: string;
  examYear: string;
  paperType: 'previous_year' | 'model_official' | 'verified_practice';
  fileName: string;
  contentText: string;
  isOfficial: boolean;
  uploadedBy: string;
  uploaderName: string;
  createdAt?: { toDate?: () => Date } | Date;
  updatedAt?: { toDate?: () => Date } | Date;
}

export interface ClassAssignment {
  id: string;
  title: string;
  description: string;
  category: EducationCategory;
  subjectName: string;
  semester: string;
  dueDate: string;
  maxMarks: number;
  createdBy: string;
  creatorName: string;
  createdAt?: { toDate?: () => Date } | Date;
  updatedAt?: { toDate?: () => Date } | Date;
}

export interface TopicProgress {
  id: string;
  userId: string;
  subjectName: string;
  chapterId: string;
  chapterTitle: string;
  status: 'in_progress' | 'completed';
  completedAt?: string;
  updatedAt?: { toDate?: () => Date } | Date;
}

export interface SubjectiveQuestion {
  question: string;
  marks: number;
  modelAnswer: string;
  keyPoints: string[];
}
