export type StudentStatus = 'active' | 'transferred' | 'graduated';

export interface Student {
  id: string;
  full_name: string;
  gender: 'M' | 'F';
  grade: number;
  section: string;
  date_of_birth: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
  address: string | null;
  status: StudentStatus;
  photo_path?: string | null;
  created_at: string;
}

export interface Mark {
  academic_year: string;
  id: string;
  student_id: string;
  subject: string;
  term: string;
  score: number;
  created_at: string;
}

export type AttendanceStatus = 'present' | 'absent' | 'late';

export interface Attendance {
  academic_year: string;
  id: string;
  student_id: string;
  date: string;
  status: AttendanceStatus;
  created_at: string;
}

export interface ReportRemark {
  academic_year: string;
  id: string;
  student_id: string;
  term: string;
  remark: string | null;
  conduct: string | null;
  created_at: string;
}

export interface StudentInput {
  full_name: string;
  gender: 'M' | 'F';
  grade: number;
  section: string;
  date_of_birth: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
  address: string | null;
  status: StudentStatus;
  photo_path?: string | null;
}

