import type { CodingLang, CourseItem, UserProfile } from './types';

export const HERO_IMAGE = '/src/assets/images/hero_campus_banner_1798725900511.jpg';

export const COURSE_IMAGES: Record<string, string> = {
  cs: '/src/assets/images/course_cs_algorithms_1798725899040.jpg',
  physics: '/src/assets/images/course_physics_lab_1798725900523.jpg',
  math: '/src/assets/images/course_math_calculus_1798725900606.jpg',
  chemistry: '/src/assets/images/course_chemistry_mol_1798725900562.jpg',
};

export const DEFAULT_SUBJECTS = [
  'Mathematics',
  'Physics',
  'Chemistry',
  'Computer Science',
  'Data Structures & Algorithms',
  'Web Development',
  'Database Systems (SQL)',
  'Electronics Engineering',
  'English & Communication',
  'Biology',
  'Economics',
  'General Studies',
];

export const LANGUAGES_LIST = [
  'English',
  'Hindi',
  'Kannada',
  'Tamil',
  'Telugu',
  'Spanish',
  'French',
  'German',
];

export interface CodingLanguageSpec {
  id: CodingLang;
  label: string;
  monacoLang: string;
  starterCode: string;
  tutorials: { title: string; level: string; summary: string; snippet: string }[];
  challenges: { id: string; title: string; difficulty: string; prompt: string; sample: string }[];
}

export const CODING_LANGUAGES: CodingLanguageSpec[] = [
  {
    id: 'python',
    label: 'Python',
    monacoLang: 'python',
    starterCode: `def fibonacci(n: int) -> list[int]:
    if n <= 0:
        return []
    seq = [0, 1]
    while len(seq) < n:
        seq.append(seq[-1] + seq[-2])
    return seq[:n]

print(fibonacci(8))`,
    tutorials: [
      { title: 'Variables, Types & Control Flow', level: 'Beginner', summary: 'Store values, write conditionals, and iterate cleanly with loops.', snippet: 'for i in range(1, 6):\n    print(i * i)' },
      { title: 'Lists, Dictionaries & Comprehensions', level: 'Intermediate', summary: 'Transform structured data concisely using Pythonic comprehensions.', snippet: 'squares = {x: x*x for x in range(5)}' },
      { title: 'Dynamic Programming Fundamentals', level: 'Advanced', summary: 'Use memoization and tabulation to turn exponential recursion into linear time.', snippet: 'from functools import lru_cache\n@lru_cache(None)\ndef ways(n): return 1 if n <= 1 else ways(n-1) + ways(n-2)' },
    ],
    challenges: [
      { id: 'py-palindrome', title: 'Palindrome Checker', difficulty: 'Beginner', prompt: 'Write a function that returns True if a string reads the same forward and backward ignoring spaces and case.', sample: 'def is_palindrome(s: str) -> bool:\n    clean = "".join(c.lower() for c in s if c.isalnum())\n    return clean == clean[::-1]' },
      { id: 'py-two-sum', title: 'Two Sum Index Finder', difficulty: 'Intermediate', prompt: 'Given an integer list and target, return indices of two numbers that sum to target in O(n) time.', sample: 'def two_sum(nums, target):\n    seen = {}\n    for i, n in enumerate(nums):\n        if target - n in seen:\n            return [seen[target - n], i]\n        seen[n] = i' },
    ],
  },
  {
    id: 'javascript',
    label: 'JavaScript',
    monacoLang: 'javascript',
    starterCode: `function groupByCategory(items) {
  return items.reduce((acc, item) => {
    const key = item.category;
    acc[key] = acc[key] ? [...acc[key], item.name] : [item.name];
    return acc;
  }, {});
}

const sample = [
  { name: "Calculus", category: "Math" },
  { name: "Linear Algebra", category: "Math" },
  { name: "Optics", category: "Physics" },
];
console.log(groupByCategory(sample));`,
    tutorials: [
      { title: 'Modern ES6+ Syntax & Functions', level: 'Beginner', summary: 'Arrow functions, destructuring, template literals, and const/let scoping.', snippet: 'const greet = ({ name }) => `Hello, ${name}`;' },
      { title: 'Promises & Async/Await', level: 'Intermediate', summary: 'Handle asynchronous workflows without nested callbacks.', snippet: 'const data = await fetch(url).then(r => r.json());' },
      { title: 'Closures & Event Loop', level: 'Advanced', summary: 'Understand lexical scope, microtasks, and macrotask scheduling.', snippet: 'const counter = (n = 0) => () => ++n;' },
    ],
    challenges: [
      { id: 'js-debounce', title: 'Debounce Utility', difficulty: 'Intermediate', prompt: 'Create a debounce wrapper that delays calling a function until wait ms have passed since the last call.', sample: 'function debounce(fn, wait) {\n  let timer;\n  return (...args) => {\n    clearTimeout(timer);\n    timer = setTimeout(() => fn(...args), wait);\n  };\n}' },
      { id: 'js-flatten', title: 'Deep Array Flatten', difficulty: 'Intermediate', prompt: 'Write a recursive function that flattens arbitrarily nested arrays into one flat array.', sample: 'const flatten = (arr) => arr.reduce((a, b) => a.concat(Array.isArray(b) ? flatten(b) : b), []);' },
    ],
  },
  {
    id: 'java',
    label: 'Java',
    monacoLang: 'java',
    starterCode: `import java.util.*;

public class Main {
    public static int binarySearch(int[] arr, int target) {
        int lo = 0, hi = arr.length - 1;
        while (lo <= hi) {
            int mid = lo + (hi - lo) / 2;
            if (arr[mid] == target) return mid;
            if (arr[mid] < target) lo = mid + 1;
            else hi = mid - 1;
        }
        return -1;
    }

    public static void main(String[] args) {
        int[] nums = {2, 5, 8, 12, 16, 23, 38};
        System.out.println("Index: " + binarySearch(nums, 16));
    }
}`,
    tutorials: [
      { title: 'Classes, Objects & Encapsulation', level: 'Beginner', summary: 'Model domain entities cleanly with constructors and private fields.', snippet: 'public class Student { private final String name; }' },
      { title: 'Collections Framework & Generics', level: 'Intermediate', summary: 'Pick between ArrayList, HashMap, TreeSet, and PriorityQueue.', snippet: 'Map<String, Integer> scores = new HashMap<>();' },
      { title: 'Streams & Concurrency Basics', level: 'Advanced', summary: 'Write declarative pipelines and avoid shared mutable state.', snippet: 'nums.stream().filter(n -> n > 10).sorted().toList();' },
    ],
    challenges: [
      { id: 'java-anagram', title: 'Valid Anagram', difficulty: 'Beginner', prompt: 'Return true if two lowercase strings contain identical character frequencies.', sample: 'boolean isAnagram(String a, String b) {\n  if (a.length() != b.length()) return false;\n  int[] freq = new int[26];\n  for (int i = 0; i < a.length(); i++) { freq[a.charAt(i)-97]++; freq[b.charAt(i)-97]--; }\n  for (int f : freq) if (f != 0) return false;\n  return true;\n}' },
    ],
  },
  {
    id: 'cpp',
    label: 'C++',
    monacoLang: 'cpp',
    starterCode: `#include <iostream>
#include <vector>
#include <algorithm>

int main() {
    std::vector<int> values = {9, 3, 7, 1, 5, 8};
    std::sort(values.begin(), values.end());
    for (int v : values) {
        std::cout << v << " ";
    }
    return 0;
}`,
    tutorials: [
      { title: 'References, Pointers & RAII', level: 'Beginner', summary: 'Manage memory safely using stack lifetime and smart pointers.', snippet: 'auto ptr = std::make_unique<int>(42);' },
      { title: 'STL Containers & Algorithms', level: 'Intermediate', summary: 'Combine std::vector, std::unordered_map, and std::sort.', snippet: 'std::sort(v.begin(), v.end(), std::greater<int>());' },
      { title: 'Graph BFS & Dijkstra', level: 'Advanced', summary: 'Implement shortest path traversal with priority queues.', snippet: 'std::priority_queue<std::pair<int,int>, std::vector<std::pair<int,int>>, std::greater<>> pq;' },
    ],
    challenges: [
      { id: 'cpp-max-sub', title: 'Kadane Maximum Subarray', difficulty: 'Intermediate', prompt: 'Find the contiguous subarray with the largest sum in O(n) time.', sample: 'int maxSub(const std::vector<int>& a) {\n  int cur = a[0], best = a[0];\n  for (size_t i = 1; i < a.size(); ++i) {\n    cur = std::max(a[i], cur + a[i]);\n    best = std::max(best, cur);\n  }\n  return best;\n}' },
    ],
  },
  {
    id: 'c',
    label: 'C',
    monacoLang: 'c',
    starterCode: `#include <stdio.h>

int gcd(int a, int b) {
    while (b != 0) {
        int temp = b;
        b = a % b;
        a = temp;
    }
    return a;
}

int main(void) {
    printf("GCD(48, 18) = %d\\n", gcd(48, 18));
    return 0;
}`,
    tutorials: [
      { title: 'Pointers & Arrays', level: 'Beginner', summary: 'Understand memory addresses, pointer arithmetic, and null termination.', snippet: 'int x = 10; int *p = &x;' },
      { title: 'Structs & Dynamic Allocation', level: 'Intermediate', summary: 'Allocate with malloc and always pair with free.', snippet: 'int *arr = malloc(n * sizeof(int));\nfree(arr);' },
    ],
    challenges: [
      { id: 'c-reverse', title: 'In-place String Reversal', difficulty: 'Beginner', prompt: 'Reverse a mutable null-terminated string without allocating extra memory.', sample: 'void rev(char *s) {\n  int i = 0, j = strlen(s) - 1;\n  while (i < j) { char t = s[i]; s[i++] = s[j]; s[j--] = t; }\n}' },
    ],
  },
  {
    id: 'sql',
    label: 'SQL',
    monacoLang: 'sql',
    starterCode: `SELECT
  s.department,
  COUNT(e.student_id) AS enrolled_students,
  ROUND(AVG(e.score), 2) AS avg_score
FROM subjects s
JOIN enrollments e ON e.subject_id = s.id
WHERE e.completed = TRUE
GROUP BY s.department
HAVING COUNT(e.student_id) >= 5
ORDER BY avg_score DESC;`,
    tutorials: [
      { title: 'SELECT, WHERE & ORDER BY', level: 'Beginner', summary: 'Filter, project, and sort relational rows cleanly.', snippet: 'SELECT name, grade FROM students WHERE grade >= 85 ORDER BY grade DESC;' },
      { title: 'JOINs & Aggregations', level: 'Intermediate', summary: 'Combine normalized tables with INNER/LEFT JOIN and GROUP BY.', snippet: 'SELECT c.title, COUNT(*) FROM courses c LEFT JOIN enrollments e ON e.course_id = c.id GROUP BY c.title;' },
      { title: 'Window Functions & CTEs', level: 'Advanced', summary: 'Compute rankings and running averages without losing row granularity.', snippet: 'RANK() OVER (PARTITION BY subject ORDER BY score DESC)' },
    ],
    challenges: [
      { id: 'sql-second-max', title: 'Second Highest Score', difficulty: 'Intermediate', prompt: 'Write a SQL query to return the second highest distinct score from an exam_results table.', sample: 'SELECT MAX(score) AS second_highest\nFROM exam_results\nWHERE score < (SELECT MAX(score) FROM exam_results);' },
    ],
  },
  {
    id: 'html',
    label: 'HTML',
    monacoLang: 'html',
    starterCode: `<main style="font-family: system-ui, sans-serif; max-width: 460px; margin: 24px auto; padding: 20px; border: 1px solid #cbd5e1; border-radius: 12px;">
  <h2 style="margin: 0 0 8px; color: #0f172a;">Study Card</h2>
  <p style="margin: 0 0 12px; color: #475569; line-height: 1.5;">
    Semantic HTML improves accessibility, keyboard navigation, and search clarity.
  </p>
  <button style="background: #2563eb; color: white; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer;">
    Mark Complete
  </button>
</main>`,
    tutorials: [
      { title: 'Semantic Landmarks', level: 'Beginner', summary: 'Use header, nav, main, article, section, and footer meaningfully.', snippet: '<article><h2>Lesson 1</h2><p>Content...</p></article>' },
      { title: 'Accessible Forms & Labels', level: 'Intermediate', summary: 'Always pair form inputs with labels and appropriate input types.', snippet: '<label for="email">Email</label>\n<input id="email" type="email" required />' },
    ],
    challenges: [
      { id: 'html-card', title: 'Accessible Profile Card', difficulty: 'Beginner', prompt: 'Build a semantic card with heading hierarchy, figure/figcaption, and an accessible action link.', sample: '<article>\n  <figure><figcaption>Ada Lovelace</figcaption></figure>\n  <p>Mathematician and computing pioneer.</p>\n</article>' },
    ],
  },
  {
    id: 'css',
    label: 'CSS',
    monacoLang: 'css',
    starterCode: `/* Modern responsive grid card layout */
.card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 1rem;
}

.card {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 0.75rem;
  padding: 1.25rem;
  transition: transform 180ms ease;
}

.card:hover {
  transform: translateY(-2px);
}`,
    tutorials: [
      { title: 'Flexbox Alignment', level: 'Beginner', summary: 'Distribute space along one axis with justify-content and align-items.', snippet: '.row { display: flex; align-items: center; gap: 1rem; }' },
      { title: 'CSS Grid Auto-Fit', level: 'Intermediate', summary: 'Create fluid multi-column layouts without fragile breakpoints.', snippet: 'grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));' },
    ],
    challenges: [
      { id: 'css-center', title: 'Fluid Two-Column Layout', difficulty: 'Beginner', prompt: 'Create a layout with a fixed 240px sidebar and flexible content pane that stacks on mobile.', sample: '.shell { display: grid; grid-template-columns: 240px 1fr; gap: 1rem; }\n@media (max-width: 768px) { .shell { grid-template-columns: 1fr; } }' },
    ],
  },
];

// Curated legitimate educational courses (real open educational URLs)
export const CURATED_COURSES: Omit<CourseItem, 'id' | 'createdBy'>[] = [
  {
    title: 'Introduction to Algorithms & Data Structures',
    subjectName: 'Computer Science',
    category: 'Engineering',
    level: 'engineering',
    instructorName: 'MIT OpenCourseWare (6.006)',
    instructorBio: 'Open university curriculum covering asymptotic complexity, trees, hashing, graphs, and dynamic programming.',
    description: 'Master core problem-solving techniques including divide-and-conquer, sorting, graph traversal, and shortest paths using official open lecture archives.',
    videoUrl: 'https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/',
    resourceUrl: 'https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/pages/lecture-notes/',
    imageKey: 'cs',
    lessonCount: 12,
    durationMinutes: 540,
    isPublished: true,
  },
  {
    title: 'Single Variable & Multivariable Calculus',
    subjectName: 'Mathematics',
    category: 'Mathematics',
    level: 'college',
    instructorName: 'Khan Academy Mathematics',
    instructorBio: 'Structured self-paced mathematics library covering limits, derivatives, integrals, and series.',
    description: 'Build strong geometric and analytical intuition for differentiation, integration techniques, differential equations, and multivariable vector fields.',
    videoUrl: 'https://www.khanacademy.org/math/calculus-1',
    resourceUrl: 'https://www.khanacademy.org/math/linear-algebra',
    imageKey: 'math',
    lessonCount: 10,
    durationMinutes: 420,
    isPublished: true,
  },
  {
    title: 'Classical Mechanics, Waves & Optics',
    subjectName: 'Physics',
    category: 'Sciences',
    level: 'college',
    instructorName: 'Khan Academy Physics',
    instructorBio: 'Concept-first physics lessons paired with worked problems and visual derivations.',
    description: 'Explore kinematics, Newtonian dynamics, conservation laws, harmonic motion, waves, and geometric/physical optics.',
    videoUrl: 'https://www.khanacademy.org/science/physics',
    resourceUrl: 'https://openstax.org/details/books/university-physics-volume-1',
    imageKey: 'physics',
    lessonCount: 9,
    durationMinutes: 390,
    isPublished: true,
  },
  {
    title: 'General Chemistry & Molecular Structure',
    subjectName: 'Chemistry',
    category: 'Sciences',
    level: 'school',
    instructorName: 'OpenStax Chemistry Archive',
    instructorBio: 'Peer-reviewed open educational textbook and conceptual problem sets.',
    description: 'Understand atomic structure, chemical bonding, stoichiometry, thermodynamics, acid-base equilibrium, and reaction kinetics.',
    videoUrl: 'https://www.khanacademy.org/science/chemistry',
    resourceUrl: 'https://openstax.org/details/books/chemistry-2e',
    imageKey: 'chemistry',
    lessonCount: 8,
    durationMinutes: 320,
    isPublished: true,
  },
  {
    title: 'Modern Full-Stack Web Engineering',
    subjectName: 'Web Development',
    category: 'Engineering',
    level: 'engineering',
    instructorName: 'MDN Web Docs Curriculum',
    instructorBio: 'Official standards-based curriculum covering HTML, CSS, JavaScript, accessibility, and web APIs.',
    description: 'Learn semantic markup, responsive layout architecture, asynchronous JavaScript, browser security, and REST API integration.',
    videoUrl: 'https://developer.mozilla.org/en-US/curriculum/',
    resourceUrl: 'https://developer.mozilla.org/en-US/docs/Web',
    imageKey: 'cs',
    lessonCount: 14,
    durationMinutes: 480,
    isPublished: true,
  },
  {
    title: 'Relational Database Design & SQL',
    subjectName: 'Database Systems (SQL)',
    category: 'Engineering',
    level: 'college',
    instructorName: 'PostgreSQL Official Documentation',
    instructorBio: 'Comprehensive open documentation covering relational modeling, indexing, transactions, and SQL queries.',
    description: 'Design normalized schemas, write expressive JOINs and window functions, understand ACID transactions, and optimize query plans.',
    videoUrl: 'https://www.postgresql.org/docs/current/tutorial.html',
    resourceUrl: 'https://www.khanacademy.org/computing/computer-programming/sql',
    imageKey: 'math',
    lessonCount: 8,
    durationMinutes: 300,
    isPublished: true,
  },
];

export interface BadgeDef {
  id: string;
  title: string;
  description: string;
  check: (profile: UserProfile, counts: { notes: number; quizzes: number; tasksDone: number; posts: number; coursesDone: number }) => boolean;
}

export const BADGE_DEFINITIONS: BadgeDef[] = [
  {
    id: 'first-steps',
    title: 'First Milestone',
    description: 'Earned your first 20 learning points.',
    check: (p) => p.points >= 20,
  },
  {
    id: 'streak-3',
    title: '3-Day Streak',
    description: 'Maintained active study sessions for 3 consecutive days.',
    check: (p) => p.streak >= 3,
  },
  {
    id: 'note-taker',
    title: 'Smart Scholar',
    description: 'Generated and saved at least 1 Smart Notes guide.',
    check: (_p, c) => c.notes >= 1,
  },
  {
    id: 'exam-ready',
    title: 'Exam Challenger',
    description: 'Completed 2 or more quizzes or mock exams.',
    check: (_p, c) => c.quizzes >= 2,
  },
  {
    id: 'planner-pro',
    title: 'Consistent Planner',
    description: 'Marked 3 or more study planner tasks complete.',
    check: (_p, c) => c.tasksDone >= 3,
  },
  {
    id: 'contributor',
    title: 'Community Helper',
    description: 'Shared a question, note, or resource with peers.',
    check: (_p, c) => c.posts >= 1,
  },
  {
    id: 'centurion',
    title: 'Point Centurion',
    description: 'Accumulated 100+ verified learning points.',
    check: (p) => p.points >= 100,
  },
  {
    id: 'graduate',
    title: 'Course Finisher',
    description: 'Completed a Virtual Classroom course.',
    check: (_p, c) => c.coursesDone >= 1,
  },
];
