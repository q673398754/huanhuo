export type TaskStatus = 'open' | 'claimed' | 'submitted' | 'accepted' | 'cancelled';

export interface UserLite {
  id: number;
  name: string;
  rating: number | null;
  ratingCount: number;
  completed: number;
  abandoned: number;
}

export interface User extends UserLite {
  email?: string;
  bio: string;
  role: string;
  credits: number;
  frozen: number;
  createdAt: number;
}

export interface Task {
  id: number;
  title: string;
  description: string;
  category: string;
  credits: number;
  deliverable: string;
  deadline: number;
  status: TaskStatus;
  submission: string;
  feedback: string;
  submittedAt: number | null;
  acceptedAt: number | null;
  acceptedBy: string | null;
  createdAt: number;
  updatedAt: number;
  owner: UserLite;
  worker: UserLite | null;
}

export interface Review {
  id: number;
  rating: number;
  comment: string;
  createdAt: number;
  reviewer: { id: number; name: string };
  targetId?: number;
  taskTitle?: string;
}

export interface LedgerItem {
  id: number;
  delta: number;
  balanceAfter: number;
  reason: string;
  taskId: number | null;
  createdAt: number;
}

export interface ReportItem {
  id: number;
  reason: string;
  status: string;
  createdAt: number;
  taskId: number;
  taskTitle: string;
  taskStatus: string;
  credits: number;
  reporter: { id: number; name: string };
}

export interface Rules {
  signupGrant: number;
  autoAcceptDays: number;
  maxActiveClaims: number;
  dailyPublishLimit: number;
  minCredits: number;
  maxCredits: number;
  maxDeadlineDays: number;
  categories: string[];
}

export interface Stats {
  open: number;
  completed: number;
  users: number;
  exchanged: number;
}

export interface PublishInput {
  title: string;
  description: string;
  category: string;
  credits: number;
  deliverable: string;
  deadlineDays: number;
  agree: boolean;
}

export interface TaskQuery {
  status?: string;
  category?: string;
  q?: string;
  sort?: string;
  page?: number;
}

export interface Api {
  me(): Promise<User | null>;
  login(email: string, password: string): Promise<User>;
  register(name: string, email: string, password: string): Promise<User>;
  logout(): Promise<void>;
  rules(): Promise<Rules>;
  stats(): Promise<Stats>;
  tasks(query: TaskQuery): Promise<{ items: Task[]; total: number; page: number; pageSize: number }>;
  task(id: number): Promise<{ task: Task; reviews: Review[]; reportCount?: number }>;
  publish(input: PublishInput): Promise<Task>;
  claim(id: number): Promise<Task>;
  submit(id: number, submission: string): Promise<Task>;
  accept(id: number): Promise<Task>;
  reject(id: number, feedback: string): Promise<Task>;
  cancel(id: number): Promise<Task>;
  abandon(id: number): Promise<Task>;
  report(id: number, reason: string): Promise<void>;
  review(id: number, rating: number, comment: string): Promise<Task>;
  myTasks(): Promise<{ published: Task[]; claimed: Task[] }>;
  ledger(): Promise<{ items: LedgerItem[]; credits: number; frozen: number }>;
  user(id: number): Promise<{ user: User; reviews: Review[]; published: Task[]; worked: Task[] }>;
  adminReports(status: string): Promise<{ items: ReportItem[] }>;
  resolveReport(id: number, action: 'dismiss' | 'remove'): Promise<void>;
}
