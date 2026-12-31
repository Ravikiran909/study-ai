import type { EducationCategory, EducationLevel, UserProfile } from './types';

export interface EducationCategoryMeta {
  id: EducationCategory;
  group: 'School' | 'Higher Secondary' | 'Diploma' | 'Undergraduate' | 'Engineering' | 'Educator';
  label: string;
  shortLabel: string;
  description: string;
  broadLevel: EducationLevel;
  defaultBoards: string[];
  defaultCourses: string[];
  years: string[];
  semesters: string[];
  hasBranch: boolean;
  defaultBranches?: string[];
}

export interface CurriculumChapter {
  id: string;
  number: number;
  title: string;
  topics: string[];
  objectives: string[];
  keyConcepts?: string[];
}

export interface CurriculumSubjectTemplate {
  name: string;
  code: string;
  categories: EducationCategory[];
  courses?: string[];
  branches?: string[];
  semesterHint: string;
  description: string;
  isPractical?: boolean;
  chapters: CurriculumChapter[];
}

export interface PathwayGuide {
  id: string;
  stage: EducationCategory[];
  title: string;
  category: 'Higher Studies' | 'Entrance Exam' | 'Scholarship' | 'Career Path' | 'Internship & Prep';
  summary: string;
  keyItems: string[];
  officialNote: string;
}

export const EDUCATION_CATEGORIES: EducationCategoryMeta[] = [
  {
    id: 'school_10',
    group: 'School',
    label: '10th Standard (SSLC / Board)',
    shortLabel: '10th Std',
    description: 'High school board preparation across CBSE, ICSE, Karnataka State Board, and other state boards.',
    broadLevel: 'school',
    defaultBoards: ['CBSE', 'ICSE', 'Karnataka State Board (SSLC)', 'Maharashtra SSC', 'Tamil Nadu SSLC', 'Other State Board'],
    defaultCourses: ['10th Standard'],
    years: ['Class 10'],
    semesters: ['Annual / Board Year'],
    hasBranch: false,
  },
  {
    id: 'puc_11',
    group: 'Higher Secondary',
    label: '11th Standard / 1st PUC',
    shortLabel: '11th / 1st PUC',
    description: 'Higher secondary foundations in Science (PCMB/PCMC), Commerce, or Arts.',
    broadLevel: 'school',
    defaultBoards: ['Karnataka PUC', 'CBSE', 'ICSE / ISC', 'State Higher Secondary Board'],
    defaultCourses: ['Science (PCMB)', 'Science (PCMC)', 'Commerce', 'Arts / Humanities'],
    years: ['11th / 1st PUC'],
    semesters: ['Annual'],
    hasBranch: false,
  },
  {
    id: 'puc_12',
    group: 'Higher Secondary',
    label: '12th Standard / 2nd PUC',
    shortLabel: '12th / 2nd PUC',
    description: 'Board exam mastery plus entrance prep for engineering, medicine, commerce, and degree programs.',
    broadLevel: 'school',
    defaultBoards: ['Karnataka PUC', 'CBSE', 'ICSE / ISC', 'State Higher Secondary Board'],
    defaultCourses: ['Science (PCMB)', 'Science (PCMC)', 'Commerce', 'Arts / Humanities'],
    years: ['12th / 2nd PUC'],
    semesters: ['Annual / Board Year'],
    hasBranch: false,
  },
  {
    id: 'diploma',
    group: 'Diploma',
    label: 'Diploma / Polytechnic',
    shortLabel: 'Diploma',
    description: 'Semester-wise technical diploma with practical labs, core engineering fundamentals, and projects.',
    broadLevel: 'college',
    defaultBoards: ['Karnataka DTE (Polytechnic)', 'State Board of Technical Education', 'Autonomous Polytechnic', 'Other Technical Board'],
    defaultCourses: [
      'Diploma in Computer Science',
      'Diploma in Electronics',
      'Diploma in Mechanical',
      'Diploma in Civil',
      'Other Diploma Course',
    ],
    years: ['Year 1', 'Year 2', 'Year 3'],
    semesters: ['Semester 1', 'Semester 2', 'Semester 3', 'Semester 4', 'Semester 5', 'Semester 6'],
    hasBranch: true,
    defaultBranches: ['Computer Science', 'Electronics & Communication', 'Mechanical', 'Civil', 'Electrical', 'Other'],
  },
  {
    id: 'undergraduate',
    group: 'Undergraduate',
    label: 'Undergraduate Degree',
    shortLabel: 'Degree (UG)',
    description: 'Semester-wise degree curriculum for BCA, BBA, BCom, BA, BSc, and other UG programs.',
    broadLevel: 'college',
    defaultBoards: ['Bangalore University', 'Mysore University', 'Mangalore University', 'Autonomous University', 'Central University', 'Other University'],
    defaultCourses: ['BCA', 'BBA', 'BCom', 'BA', 'BSc', 'Other Degree Course'],
    years: ['Year 1', 'Year 2', 'Year 3', 'Year 4'],
    semesters: ['Semester 1', 'Semester 2', 'Semester 3', 'Semester 4', 'Semester 5', 'Semester 6', 'Semester 7', 'Semester 8'],
    hasBranch: true,
    defaultBranches: ['Computer Applications', 'Data & Analytics', 'Finance & Accounting', 'Management', 'Physics/Math/CS', 'Economics', 'Other'],
  },
  {
    id: 'engineering',
    group: 'Engineering',
    label: 'Engineering Degree (BE / BTech)',
    shortLabel: 'Engineering',
    description: 'Branch- and semester-wise engineering learning with labs, coding, projects, and interview prep.',
    broadLevel: 'engineering',
    defaultBoards: ['VTU (Visvesvaraya Technological University)', 'Autonomous Engineering College', 'Anna University', 'Mumbai University', 'JNTU', 'NIT / IIT / IIIT', 'Other University'],
    defaultCourses: ['BE / BTech'],
    years: ['Year 1', 'Year 2', 'Year 3', 'Year 4'],
    semesters: ['Semester 1', 'Semester 2', 'Semester 3', 'Semester 4', 'Semester 5', 'Semester 6', 'Semester 7', 'Semester 8'],
    hasBranch: true,
    defaultBranches: [
      'Computer Science Engineering',
      'Information Science',
      'Electronics and Communication',
      'Electrical Engineering',
      'Mechanical Engineering',
      'Civil Engineering',
      'Artificial Intelligence and Machine Learning',
      'Data Science',
      'Other Engineering Branch',
    ],
  },
];

export const DEFAULT_BOARDS_UNIVERSITIES = [
  { name: 'CBSE', kind: 'board' as const, region: 'National (India)', description: 'Central Board of Secondary Education (Classes 10–12).' },
  { name: 'ICSE / ISC', kind: 'board' as const, region: 'National (India)', description: 'Council for the Indian School Certificate Examinations.' },
  { name: 'Karnataka State Board (SSLC)', kind: 'board' as const, region: 'Karnataka', description: 'KSEAB Secondary School Leaving Certificate (10th Standard).' },
  { name: 'Karnataka PUC', kind: 'board' as const, region: 'Karnataka', description: 'Pre-University Education Department (1st & 2nd PUC).' },
  { name: 'Karnataka DTE (Polytechnic)', kind: 'board' as const, region: 'Karnataka', description: 'Department of Technical Education Diploma curriculum.' },
  { name: 'VTU (Visvesvaraya Technological University)', kind: 'university' as const, region: 'Karnataka', description: 'BE / BTech engineering semester syllabus across Karnataka.' },
  { name: 'Bangalore University', kind: 'university' as const, region: 'Karnataka', description: 'Undergraduate degree programs (BCA, BCom, BBA, BSc, BA).' },
  { name: 'Autonomous University / College', kind: 'university' as const, region: 'Flexible', description: 'Institution-specific semester-wise curriculum structure.' },
];

export const CURRICULUM_SUBJECTS: CurriculumSubjectTemplate[] = [
  // 10th Standard
  {
    name: 'Mathematics',
    code: 'MATH-10',
    categories: ['school_10'],
    semesterHint: 'Class 10',
    description: 'Real numbers, polynomials, quadratic equations, triangles, trigonometry, and statistics.',
    chapters: [
      { id: 'm10-1', number: 1, title: 'Real Numbers & Polynomials', topics: ['Euclid’s Division Lemma', 'Fundamental Theorem of Arithmetic', 'Zeros of a Polynomial'], objectives: ['Apply prime factorization to find HCF/LCM', 'Relate zeros and coefficients of quadratic polynomials'], keyConcepts: ['HCF × LCM = a × b', 'α + β = -b/a, αβ = c/a'] },
      { id: 'm10-2', number: 2, title: 'Quadratic Equations & Arithmetic Progressions', topics: ['Factorization & Quadratic Formula', 'Nature of Roots', 'nth Term & Sum of AP'], objectives: ['Solve word problems using quadratics', 'Compute AP terms and partial sums'], keyConcepts: ['D = b² - 4ac', 'a_n = a + (n-1)d'] },
      { id: 'm10-3', number: 3, title: 'Trigonometry & Applications', topics: ['Trigonometric Ratios', 'Standard Identities', 'Heights & Distances'], objectives: ['Prove standard identities', 'Solve elevation and depression problems'], keyConcepts: ['sin²θ + cos²θ = 1', 'tan θ = sin θ / cos θ'] },
      { id: 'm10-4', number: 4, title: 'Statistics & Probability', topics: ['Mean, Median, Mode of Grouped Data', 'Classical Probability'], objectives: ['Interpret grouped frequency tables', 'Calculate single-event probabilities'], keyConcepts: ['P(E) = favorable / total outcomes'] },
    ],
  },
  {
    name: 'Science',
    code: 'SCI-10',
    categories: ['school_10'],
    semesterHint: 'Class 10',
    description: 'Core Physics, Chemistry, and Biology concepts for 10th board examinations.',
    chapters: [
      { id: 's10-1', number: 1, title: 'Chemical Reactions & Equations', topics: ['Balancing Equations', 'Types of Reactions', 'Corrosion & Rancidity'], objectives: ['Balance chemical equations accurately', 'Classify combination, decomposition, and redox reactions'], keyConcepts: ['Oxidation & Reduction', 'Law of Conservation of Mass'] },
      { id: 's10-2', number: 2, title: 'Light: Reflection & Refraction', topics: ['Spherical Mirrors', 'Lens Formula', 'Power of a Lens'], objectives: ['Draw ray diagrams accurately', 'Solve mirror and lens numericals'], keyConcepts: ['1/f = 1/v + 1/u', 'P = 1/f (in metres)'] },
      { id: 's10-3', number: 3, title: 'Electricity & Magnetic Effects', topics: ['Ohm’s Law', 'Series & Parallel Resistors', 'Joule Heating'], objectives: ['Calculate equivalent resistance and electrical power', 'Explain Fleming’s rules'], keyConcepts: ['V = IR', 'P = VI = I²R'] },
      { id: 's10-4', number: 4, title: 'Life Processes & Heredity', topics: ['Nutrition & Respiration', 'Transport & Excretion', 'Mendelian Traits'], objectives: ['Compare aerobic and anaerobic respiration', 'Trace monohybrid cross ratios'], keyConcepts: ['3:1 phenotypic ratio'] },
    ],
  },
  {
    name: 'Social Science',
    code: 'SOC-10',
    categories: ['school_10'],
    semesterHint: 'Class 10',
    description: 'History, Geography, Civics, and Economics fundamentals for board exams.',
    chapters: [
      { id: 'ss10-1', number: 1, title: 'Nationalism in India', topics: ['Non-Cooperation Movement', 'Civil Disobedience', 'Role of Key Leaders'], objectives: ['Explain timelines and causes of major movements'] },
      { id: 'ss10-2', number: 2, title: 'Resources & Development', topics: ['Resource Planning', 'Soil Types', 'Sustainable Development'], objectives: ['Classify natural resources and conservation methods'] },
      { id: 'ss10-3', number: 3, title: 'Power Sharing & Federalism', topics: ['Vertical & Horizontal Division', 'Indian Federal Structure'], objectives: ['Compare unitary and federal governance systems'] },
    ],
  },
  {
    name: 'English',
    code: 'ENG-10',
    categories: ['school_10', 'puc_11', 'puc_12'],
    semesterHint: 'Annual',
    description: 'Reading comprehension, grammar accuracy, structured writing, and literature analysis.',
    chapters: [
      { id: 'e10-1', number: 1, title: 'Grammar & Sentence Structure', topics: ['Tenses', 'Active & Passive Voice', 'Reported Speech', 'Modals'], objectives: ['Transform sentences accurately without changing meaning'] },
      { id: 'e10-2', number: 2, title: 'Formal Writing & Comprehension', topics: ['Formal Letters', 'Analytical Paragraphs', 'Summary Writing'], objectives: ['Draft structured exam-ready responses with clear tone'] },
    ],
  },

  // 11th / 12th / PUC
  {
    name: 'Physics',
    code: 'PHY-PUC',
    categories: ['puc_11', 'puc_12'],
    courses: ['Science (PCMB)', 'Science (PCMC)'],
    semesterHint: '1st / 2nd PUC',
    description: 'Mechanics, waves, electrostatics, magnetism, optics, and modern physics.',
    chapters: [
      { id: 'p12-1', number: 1, title: 'Electrostatics & Capacitance', topics: ['Coulomb’s Law', 'Gauss’s Law', 'Electric Potential', 'Capacitors'], objectives: ['Apply Gauss’s law to symmetric charge distributions', 'Calculate stored energy in capacitor networks'], keyConcepts: ['F = kq₁q₂/r²', 'C = ε₀A/d'] },
      { id: 'p12-2', number: 2, title: 'Current Electricity', topics: ['Drift Velocity', 'Kirchhoff’s Laws', 'Wheatstone Bridge'], objectives: ['Analyze multi-loop circuits with KCL and KVL'], keyConcepts: ['ΣI = 0', 'ΣV = 0'] },
      { id: 'p12-3', number: 3, title: 'Ray & Wave Optics', topics: ['Total Internal Reflection', 'Young’s Double Slit', 'Diffraction'], objectives: ['Derive fringe width and lens maker’s formula'], keyConcepts: ['β = λD/d'] },
      { id: 'p12-4', number: 4, title: 'Modern Physics & Semiconductors', topics: ['Photoelectric Effect', 'Bohr Model', 'p-n Junction Diode'], objectives: ['Explain Einstein’s photoelectric equation and diode rectifiers'], keyConcepts: ['Kmax = hν - φ₀'] },
    ],
  },
  {
    name: 'Chemistry',
    code: 'CHM-PUC',
    categories: ['puc_11', 'puc_12'],
    courses: ['Science (PCMB)', 'Science (PCMC)'],
    semesterHint: '1st / 2nd PUC',
    description: 'Physical, inorganic, and organic chemistry for board and competitive exams.',
    chapters: [
      { id: 'c12-1', number: 1, title: 'Solutions & Electrochemistry', topics: ['Raoult’s Law', 'Colligative Properties', 'Nernst Equation'], objectives: ['Solve molarity, molality, and cell potential problems'], keyConcepts: ['E = E° - (0.059/n) log Q'] },
      { id: 'c12-2', number: 2, title: 'Chemical Kinetics', topics: ['Rate Law', 'Order & Molecularity', 'Arrhenius Equation'], objectives: ['Determine half-life for zero and first-order reactions'], keyConcepts: ['t₁/₂ = 0.693 / k'] },
      { id: 'c12-3', number: 3, title: 'Organic Reaction Mechanisms', topics: ['Haloalkanes (SN1/SN2)', 'Alcohols & Ethers', 'Aldehydes & Ketones'], objectives: ['Predict products and distinguish functional groups'] },
    ],
  },
  {
    name: 'Mathematics',
    code: 'MAT-PUC',
    categories: ['puc_11', 'puc_12'],
    courses: ['Science (PCMB)', 'Science (PCMC)', 'Commerce'],
    semesterHint: '1st / 2nd PUC',
    description: 'Relations, matrices, calculus, vectors, 3D geometry, and probability.',
    chapters: [
      { id: 'm12-1', number: 1, title: 'Matrices & Determinants', topics: ['Matrix Operations', 'Inverse & Adjoint', 'Cramer’s Rule'], objectives: ['Solve linear systems using matrix inversion'], keyConcepts: ['A⁻¹ = adj(A) / |A|'] },
      { id: 'm12-2', number: 2, title: 'Differential Calculus', topics: ['Continuity & Differentiability', 'Chain Rule', 'Maxima & Minima'], objectives: ['Compute derivatives and optimize real-world quantities'] },
      { id: 'm12-3', number: 3, title: 'Integral Calculus & Differential Equations', topics: ['Integration by Parts', 'Definite Integrals', 'Linear ODEs'], objectives: ['Evaluate definite integrals and solve first-order ODEs'] },
    ],
  },
  {
    name: 'Biology',
    code: 'BIO-PUC',
    categories: ['puc_11', 'puc_12'],
    courses: ['Science (PCMB)'],
    semesterHint: '1st / 2nd PUC',
    description: 'Cell biology, genetics, molecular biology, biotechnology, and ecology.',
    chapters: [
      { id: 'b12-1', number: 1, title: 'Molecular Basis of Inheritance', topics: ['DNA Structure', 'Replication', 'Transcription & Translation'], objectives: ['Explain central dogma and genetic code properties'] },
      { id: 'b12-2', number: 2, title: 'Biotechnology Principles', topics: ['Recombinant DNA', 'PCR', 'Gel Electrophoresis'], objectives: ['Trace steps in gene cloning and plasmid selection'] },
    ],
  },
  {
    name: 'Computer Science',
    code: 'CS-PUC',
    categories: ['puc_11', 'puc_12'],
    courses: ['Science (PCMC)'],
    semesterHint: '1st / 2nd PUC',
    description: 'Programming fundamentals, data structures, DBMS/SQL, and computer networks.',
    chapters: [
      { id: 'cs12-1', number: 1, title: 'OOP & Data Structures', topics: ['Classes & Objects', 'Stacks & Queues', 'Sorting & Searching'], objectives: ['Implement basic stack, queue, and binary search logic'] },
      { id: 'cs12-2', number: 2, title: 'Database Concepts & SQL', topics: ['Relational Keys', 'DDL & DML Commands', 'GROUP BY Queries'], objectives: ['Write accurate SELECT, JOIN, and aggregate SQL queries'] },
    ],
  },
  {
    name: 'Accountancy',
    code: 'ACC-PUC',
    categories: ['puc_11', 'puc_12', 'undergraduate'],
    courses: ['Commerce', 'BCom', 'BBA'],
    semesterHint: 'Commerce / UG',
    description: 'Financial accounting, ledger entries, partnership accounts, and financial statements.',
    chapters: [
      { id: 'acc-1', number: 1, title: 'Journal, Ledger & Trial Balance', topics: ['Double-Entry Rules', 'Posting', 'Rectification of Errors'], objectives: ['Prepare balanced trial balances from transactions'] },
      { id: 'acc-2', number: 2, title: 'Financial Statements & Ratios', topics: ['Balance Sheet', 'Cash Flow Statement', 'Liquidity & Profitability Ratios'], objectives: ['Interpret company financial health using key ratios'] },
    ],
  },
  {
    name: 'Economics',
    code: 'ECO-PUC',
    categories: ['puc_11', 'puc_12', 'undergraduate'],
    courses: ['Commerce', 'Arts / Humanities', 'BA', 'BCom', 'BBA'],
    semesterHint: 'Commerce / Arts / UG',
    description: 'Microeconomics, demand-supply equilibrium, national income, and monetary policy.',
    chapters: [
      { id: 'eco-1', number: 1, title: 'Demand, Supply & Elasticity', topics: ['Law of Demand', 'Price Elasticity', 'Market Equilibrium'], objectives: ['Calculate price elasticity and shift demand/supply curves'] },
      { id: 'eco-2', number: 2, title: 'National Income & Inflation', topics: ['GDP vs GNP', 'Fiscal & Monetary Policy', 'Banking System'], objectives: ['Compare methods of calculating national income'] },
    ],
  },

  // Diploma, Undergraduate, Engineering Core
  {
    name: 'Engineering Mathematics',
    code: 'ENG-MATH',
    categories: ['engineering', 'diploma'],
    semesterHint: 'Sem 1–4',
    description: 'Linear algebra, multivariable calculus, differential equations, Laplace & Fourier transforms, and probability.',
    chapters: [
      { id: 'em-1', number: 1, title: 'Linear Algebra & Eigenvalues', topics: ['Rank of Matrix', 'Eigenvalues & Eigenvectors', 'Diagonalization'], objectives: ['Compute characteristic polynomials and solve AX = b'], keyConcepts: ['|A - λI| = 0'] },
      { id: 'em-2', number: 2, title: 'Ordinary & Partial Differential Equations', topics: ['Higher-Order Linear ODEs', 'Laplace Transforms', 'Fourier Series'], objectives: ['Solve engineering vibration and circuit ODEs'], keyConcepts: ['L{y′} = sY(s) - y(0)'] },
      { id: 'em-3', number: 3, title: 'Probability & Statistics for Engineers', topics: ['Random Variables', 'Normal/Binomial/Poisson Distributions', 'Hypothesis Testing'], objectives: ['Model system reliability and perform z/t tests'] },
    ],
  },
  {
    name: 'Data Structures & Algorithms',
    code: 'CS-DSA',
    categories: ['engineering', 'undergraduate', 'diploma'],
    courses: ['BE / BTech', 'BCA', 'BSc', 'Diploma in Computer Science'],
    branches: ['Computer Science Engineering', 'Information Science', 'Artificial Intelligence and Machine Learning', 'Data Science', 'Computer Applications', 'Computer Science'],
    semesterHint: 'Sem 3–4',
    description: 'Arrays, linked lists, stacks, queues, trees, graphs, dynamic programming, and complexity analysis.',
    isPractical: true,
    chapters: [
      { id: 'dsa-1', number: 1, title: 'Complexity Analysis & Linear Structures', topics: ['Big-O / Θ / Ω', 'Arrays & Linked Lists', 'Stacks & Queues'], objectives: ['Analyze time/space complexity and implement core operations'], keyConcepts: ['O(1), O(log n), O(n), O(n log n)'] },
      { id: 'dsa-2', number: 2, title: 'Trees, BSTs & Heaps', topics: ['Traversals (In/Pre/Post)', 'AVL Rotations', 'Priority Queues'], objectives: ['Implement balanced tree searches and heap sort'] },
      { id: 'dsa-3', number: 3, title: 'Graphs & Shortest Paths', topics: ['BFS & DFS', 'Dijkstra’s Algorithm', 'Minimum Spanning Trees'], objectives: ['Model networks and solve shortest-path problems'] },
      { id: 'dsa-4', number: 4, title: 'Dynamic Programming & Greedy', topics: ['Memoization vs Tabulation', 'Knapsack', 'LCS'], objectives: ['Identify overlapping subproblems and optimize brute-force recursion'] },
    ],
  },
  {
    name: 'Database Management Systems',
    code: 'CS-DBMS',
    categories: ['engineering', 'undergraduate', 'diploma'],
    courses: ['BE / BTech', 'BCA', 'BSc', 'Diploma in Computer Science'],
    semesterHint: 'Sem 4–5',
    description: 'ER modeling, relational algebra, SQL, normalization, transactions, and indexing.',
    isPractical: true,
    chapters: [
      { id: 'dbms-1', number: 1, title: 'ER Modeling & Relational Schema', topics: ['Entities & Cardinality', 'Primary & Foreign Keys', 'Relational Algebra'], objectives: ['Convert business requirements into clean ER diagrams'] },
      { id: 'dbms-2', number: 2, title: 'SQL & Normalization', topics: ['Joins & Subqueries', '1NF, 2NF, 3NF, BCNF', 'Functional Dependencies'], objectives: ['Eliminate redundancy and write complex analytical SQL'] },
      { id: 'dbms-3', number: 3, title: 'Transactions & Concurrency', topics: ['ACID Properties', 'Serializability', '2PL & Deadlocks'], objectives: ['Ensure database consistency under concurrent access'] },
    ],
  },
  {
    name: 'Operating Systems',
    code: 'CS-OS',
    categories: ['engineering', 'undergraduate', 'diploma'],
    courses: ['BE / BTech', 'BCA', 'BSc', 'Diploma in Computer Science'],
    semesterHint: 'Sem 4–5',
    description: 'Processes, threads, CPU scheduling, synchronization, deadlocks, memory management, and file systems.',
    chapters: [
      { id: 'os-1', number: 1, title: 'Processes & CPU Scheduling', topics: ['PCB & Context Switch', 'FCFS, SJF, Round Robin', 'Multithreading'], objectives: ['Compare scheduling algorithms by waiting & turnaround time'] },
      { id: 'os-2', number: 2, title: 'Synchronization & Deadlocks', topics: ['Mutexes & Semaphores', 'Banker’s Algorithm', 'Coffman Conditions'], objectives: ['Prevent race conditions and evaluate safe states'] },
      { id: 'os-3', number: 3, title: 'Virtual Memory & Paging', topics: ['Page Tables & TLB', 'LRU / FIFO Replacement', 'Thrashing'], objectives: ['Compute effective memory access time and page faults'] },
    ],
  },
  {
    name: 'Computer Networks',
    code: 'CS-CN',
    categories: ['engineering', 'undergraduate', 'diploma'],
    courses: ['BE / BTech', 'BCA', 'BSc', 'Diploma in Computer Science'],
    semesterHint: 'Sem 5–6',
    description: 'OSI & TCP/IP models, subnetting, routing protocols, congestion control, and application layer security.',
    chapters: [
      { id: 'cn-1', number: 1, title: 'OSI Model & Data Link Layer', topics: ['Layer Responsibilities', 'CRC & Error Detection', 'Sliding Window'], objectives: ['Trace encapsulation across all 7 OSI layers'] },
      { id: 'cn-2', number: 2, title: 'IP Addressing & Routing', topics: ['CIDR Subnetting', 'OSPF & BGP', 'NAT'], objectives: ['Design subnet allocations and trace routing tables'] },
      { id: 'cn-3', number: 3, title: 'Transport & Application Layer', topics: ['TCP vs UDP', '3-Way Handshake', 'DNS, HTTP/HTTPS, TLS'], objectives: ['Explain congestion control and secure web requests'] },
    ],
  },
  {
    name: 'Software Engineering',
    code: 'CS-SE',
    categories: ['engineering', 'undergraduate'],
    courses: ['BE / BTech', 'BCA', 'BSc'],
    semesterHint: 'Sem 5–6',
    description: 'SDLC models, Agile/Scrum, UML design, software testing, CI/CD, and project management.',
    chapters: [
      { id: 'se-1', number: 1, title: 'SDLC & Requirements Engineering', topics: ['Waterfall vs Agile', 'User Stories', 'SRS Documentation'], objectives: ['Select suitable lifecycle models for project constraints'] },
      { id: 'se-2', number: 2, title: 'Testing & Quality Assurance', topics: ['Unit, Integration & System Testing', 'Black-Box vs White-Box', 'Code Reviews'], objectives: ['Design comprehensive test cases covering boundary conditions'] },
    ],
  },
  {
    name: 'Artificial Intelligence & Machine Learning',
    code: 'CS-AIML',
    categories: ['engineering', 'undergraduate'],
    courses: ['BE / BTech', 'BCA', 'BSc'],
    semesterHint: 'Sem 6–7',
    description: 'Search, supervised/unsupervised learning, neural networks, evaluation metrics, and practical ML workflows.',
    isPractical: true,
    chapters: [
      { id: 'ml-1', number: 1, title: 'Supervised Learning Foundations', topics: ['Linear & Logistic Regression', 'Decision Trees', 'SVM & k-NN'], objectives: ['Train, evaluate, and regularize predictive models'], keyConcepts: ['Precision, Recall, F1, ROC-AUC'] },
      { id: 'ml-2', number: 2, title: 'Unsupervised Learning & Neural Nets', topics: ['k-Means & PCA', 'Backpropagation', 'CNNs & Transformers'], objectives: ['Reduce dimensionality and explain gradient descent updates'] },
    ],
  },
  {
    name: 'Digital Electronics & Microcontrollers',
    code: 'EC-DE',
    categories: ['engineering', 'diploma'],
    branches: ['Electronics and Communication', 'Electrical Engineering', 'Electronics & Communication', 'Electrical'],
    semesterHint: 'Sem 3–4',
    description: 'Boolean algebra, K-maps, combinational/sequential circuits, op-amps, and microcontroller interfacing.',
    isPractical: true,
    chapters: [
      { id: 'ec-1', number: 1, title: 'Boolean Algebra & K-Maps', topics: ['Logic Gates', 'SOP/POS Simplification', 'Multiplexers'], objectives: ['Minimize Boolean functions with up to 4-variable K-maps'] },
      { id: 'ec-2', number: 2, title: 'Sequential Circuits & Timers', topics: ['Flip-Flops', 'Counters & Registers', 'FSM Design'], objectives: ['Design synchronous counters and state diagrams'] },
    ],
  },
  {
    name: 'Thermodynamics & Mechanics',
    code: 'ME-TH',
    categories: ['engineering', 'diploma'],
    branches: ['Mechanical Engineering', 'Mechanical'],
    semesterHint: 'Sem 3–4',
    description: 'Laws of thermodynamics, heat transfer, strength of materials, and manufacturing processes.',
    chapters: [
      { id: 'me-1', number: 1, title: 'Laws of Thermodynamics', topics: ['First & Second Law', 'Carnot Cycle', 'Entropy'], objectives: ['Evaluate thermal efficiency for Rankine and Otto cycles'], keyConcepts: ['η = 1 - T_L / T_H'] },
      { id: 'me-2', number: 2, title: 'Strength of Materials', topics: ['Stress & Strain', 'Bending Moment Diagrams', 'Torsion'], objectives: ['Sketch shear force and bending moment diagrams for beams'] },
    ],
  },
  {
    name: 'Structural Analysis & Surveying',
    code: 'CV-SA',
    categories: ['engineering', 'diploma'],
    branches: ['Civil Engineering', 'Civil'],
    semesterHint: 'Sem 3–5',
    description: 'Concrete technology, geotechnical foundations, surveying, and structural design principles.',
    chapters: [
      { id: 'cv-1', number: 1, title: 'Surveying & Levelling', topics: ['Total Station Basics', 'Contouring', 'Traversing'], objectives: ['Compute reduced levels and area corrections accurately'] },
      { id: 'cv-2', number: 2, title: 'RCC & Structural Loads', topics: ['Dead & Live Loads', 'Limit State Method', 'Beam Reinforcement'], objectives: ['Apply safety factors to basic beam and slab design'] },
    ],
  },
  {
    name: 'Business Management & Marketing',
    code: 'MGMT-UG',
    categories: ['undergraduate'],
    courses: ['BBA', 'BCom'],
    semesterHint: 'Sem 1–4',
    description: 'Organizational behavior, marketing mix, operations strategy, and business communication.',
    chapters: [
      { id: 'bba-1', number: 1, title: 'Principles of Management', topics: ['Planning & Organizing', 'Leadership Styles', 'Motivation Theories'], objectives: ['Apply management frameworks to organizational case studies'] },
      { id: 'bba-2', number: 2, title: 'Marketing Management', topics: ['STP Framework', '4Ps / 7Ps Mix', 'Consumer Behavior'], objectives: ['Draft a positioning and channel strategy for a new product'] },
    ],
  },
];

export const CAREER_PATHWAY_GUIDES: PathwayGuide[] = [
  {
    id: 'after-10th',
    stage: ['school_10'],
    title: 'Pathways After 10th Standard',
    category: 'Higher Studies',
    summary: 'Verified broad academic streams available immediately after completing 10th / SSLC board examinations.',
    keyItems: [
      '11th / 12th PUC Science (PCMB for medical/life sciences, PCMC for engineering/CS)',
      '11th / 12th PUC Commerce (Accountancy, Business Studies, Economics, CS/Math)',
      '11th / 12th PUC Arts / Humanities (Law, Civil Services, Journalism, Psychology, Design)',
      '3-Year Polytechnic Diploma (CS, Electronics, Mechanical, Civil) with lateral entry option into BE/BTech Year 2',
    ],
    officialNote: 'Always verify exact admission cutoffs and stream combinations with your state board or college prospectus.',
  },
  {
    id: 'after-12th-exams',
    stage: ['puc_11', 'puc_12'],
    title: 'Major Entrance Exams After 12th / PUC',
    category: 'Entrance Exam',
    summary: 'Key national and state-level entrance pathways across engineering, medical, law, and undergraduate degrees.',
    keyItems: [
      'Engineering: JEE Main / Advanced, KCET, COMEDK, VITEEE, state CETs',
      'Medical & Allied: NEET-UG',
      'Central Universities & UG Degrees: CUET-UG',
      'Law & Management: CLAT, IPMAT',
      'Design & Architecture: NATA, UCEED, NID',
    ],
    officialNote: 'Exam dates, eligibility criteria, and syllabus updates should be checked on official portals (NTA, KEA, etc.).',
  },
  {
    id: 'after-diploma',
    stage: ['diploma'],
    title: 'Lateral Entry & Careers After Diploma',
    category: 'Higher Studies',
    summary: 'Students completing a 3-year technical diploma can enter degree engineering directly or enter industry roles.',
    keyItems: [
      'Lateral Entry (DCET / State ECET) directly into 2nd Year (3rd Semester) BE / BTech',
      'Junior Engineer, Lab Technician, Field Support, or Junior Developer roles',
      'Apprenticeships via NATS (National Apprenticeship Training Scheme)',
      'Specialized certifications in Cloud, Embedded Systems, CAD, or Networking',
    ],
    officialNote: 'Confirm seat matrix and lateral entry rules on your State Technical Board / CET portal.',
  },
  {
    id: 'after-degree',
    stage: ['undergraduate', 'engineering'],
    title: 'Higher Studies, Placements & Scholarships',
    category: 'Career Path',
    summary: 'Structured pathways for undergraduate and engineering students planning placements, startups, or postgraduate study.',
    keyItems: [
      'Postgraduate Exams: GATE (MTech / PSUs), CAT (MBA), JAM (MSc), GRE / IELTS (global MS)',
      'Software / Tech Interviews: DSA, DBMS, OS, Computer Networks, System Design & 2–3 deployed projects',
      'Scholarships: National Scholarship Portal (NSP), State SSP scholarships, institutional merit grants',
      'Internships: Academic research internships, open-source programs, and industry summer internships',
    ],
    officialNote: 'Verify scholarship eligibility deadlines directly on official government or university portals.',
  },
];

export function getCategoryMeta(category?: EducationCategory): EducationCategoryMeta {
  return (
    EDUCATION_CATEGORIES.find((c) => c.id === category) ||
    EDUCATION_CATEGORIES.find((c) => c.id === 'undergraduate')!
  );
}

export function getBroadEducationLevel(category?: EducationCategory): EducationLevel {
  if (!category) return 'college';
  return getCategoryMeta(category).broadLevel;
}

export function inferCategoryFromLegacy(profile: UserProfile): EducationCategory {
  if (profile.educationCategory) return profile.educationCategory;
  if (profile.role === 'teacher' || profile.role === 'admin' || profile.educationLevel === 'educator') {
    return 'engineering';
  }
  if (profile.educationLevel === 'school') return 'school_10';
  if (profile.educationLevel === 'engineering') return 'engineering';
  return 'undergraduate';
}

export function getSubjectsForSelection(params: {
  category: EducationCategory;
  courseName?: string;
  branch?: string;
}): CurriculumSubjectTemplate[] {
  const { category, courseName, branch } = params;
  const filtered = CURRICULUM_SUBJECTS.filter((s) => {
    if (!s.categories.includes(category)) return false;
    if (s.courses && courseName) {
      const courseMatch = s.courses.some(
        (c) => c.toLowerCase() === courseName.toLowerCase() || courseName.toLowerCase().includes(c.toLowerCase().split(' ')[0])
      );
      if (!courseMatch) return false;
    }
    if (s.branches && branch && branch !== 'Other' && branch !== 'Other Engineering Branch') {
      const branchMatch = s.branches.some(
        (b) => b.toLowerCase().includes(branch.toLowerCase().split(' ')[0]) || branch.toLowerCase().includes(b.toLowerCase().split(' ')[0])
      );
      if (!branchMatch) return false;
    }
    return true;
  });

  if (filtered.length > 0) return filtered;
  return CURRICULUM_SUBJECTS.filter((s) => s.categories.includes(category));
}

export function getPersonalizedSubjects(profile: UserProfile): CurriculumSubjectTemplate[] {
  const category = inferCategoryFromLegacy(profile);
  const matched = getSubjectsForSelection({
    category,
    courseName: profile.courseName,
    branch: profile.branch,
  });

  // If student selected specific subject names, prioritize them first
  if (profile.subjects && profile.subjects.length > 0) {
    const picked = matched.filter((m) =>
      profile.subjects!.some((ps) => ps.toLowerCase() === m.name.toLowerCase())
    );
    if (picked.length > 0) return picked;
  }
  return matched;
}

export function formatProfileSubtitle(profile: UserProfile): string {
  const cat = profile.educationCategory ? getCategoryMeta(profile.educationCategory).shortLabel : profile.educationLevel;
  const parts = [cat];
  if (profile.boardOrUniversity) parts.push(profile.boardOrUniversity);
  if (profile.branch) parts.push(profile.branch);
  else if (profile.courseName) parts.push(profile.courseName);
  if (profile.semester && profile.semester !== 'Annual') parts.push(profile.semester);
  return parts.join(' • ');
}

export function getTutorEduLevelFromProfile(profile: UserProfile): 'school' | 'diploma' | 'undergraduate' | 'engineering' | 'postgraduate' | 'research' {
  const cat = inferCategoryFromLegacy(profile);
  if (cat === 'school_10' || cat === 'puc_11' || cat === 'puc_12') return 'school';
  if (cat === 'diploma') return 'diploma';
  if (cat === 'engineering') return 'engineering';
  return 'undergraduate';
}
