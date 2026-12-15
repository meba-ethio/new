import { supabase } from './supabase';
import { SUBJECTS } from './constants';
import type { Attendance, AttendanceStatus, Mark, ReportRemark, Student, StudentInput } from './types';

export async function fetchStudents(): Promise<Student[]> {
  const { data, error } = await supabase
    .from('students')
    .select('*')
    .order('grade', { ascending: true })
    .order('full_name', { ascending: true });
  if (error) throw error;
  return (data ?? []) as Student[];
}

export async function createStudent(input: StudentInput): Promise<Student> {
  const { data, error } = await supabase
    .from('students')
    .insert(input)
    .select()
    .single();
  if (error) throw error;
  return data as Student;
}

export async function updateStudent(
  id: string,
  input: StudentInput
): Promise<Student> {
  const { data, error } = await supabase
    .from('students')
    .update(input)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data as Student;
}

export async function deleteStudent(id: string): Promise<void> {
  const { error } = await supabase.from('students').delete().eq('id', id);
  if (error) throw error;
}

// Supabase returns at most 1000 rows per request, and several years of records exceed that.
async function fetchAll<T>(table: string, orderBy: string, ascending: boolean): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; ) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .order(orderBy, { ascending })
      .order('id')
      .range(from, from + 999);
    if (error) throw error;
    if (!data?.length) return rows;
    rows.push(...(data as T[]));
    from += data.length;
  }
}

export async function fetchCurrentYear(): Promise<string> {
  const { data, error } = await supabase.rpc('current_academic_year');
  if (error) throw error;
  return String(data);
}

export async function fetchSubjects(): Promise<string[]> {
  const courses = await fetchAll<{ name: string }>('courses', 'created_at', true);
  const names = Array.from(new Set(courses.map((c) => c.name.trim()).filter(Boolean)));
  return names.length ? names : SUBJECTS;
}

export async function fetchMarks(): Promise<Mark[]> {
  return fetchAll<Mark>('marks', 'created_at', true);
}

export async function fetchAttendance(): Promise<Attendance[]> {
  return fetchAll<Attendance>('attendance', 'date', false);
}

export async function upsertAttendance(
  studentId: string,
  date: string,
  status: AttendanceStatus
): Promise<void> {
  const { error } = await supabase
    .from('attendance')
    .upsert(
      { student_id: studentId, date, status },
      { onConflict: 'student_id,date' }
    );
  if (error) throw error;
}

export async function fetchReportRemarks(): Promise<ReportRemark[]> {
  return fetchAll<ReportRemark>('report_remarks', 'created_at', true);
}

export async function upsertReportRemark(
  studentId: string,
  term: string,
  year: string,
  fields: { remark: string | null; conduct: string | null }
): Promise<void> {
  const { error } = await supabase
    .from('report_remarks')
    .upsert(
      { student_id: studentId, term, academic_year: year, ...fields },
      { onConflict: 'student_id,term,academic_year' }
    );
  if (error) throw error;
}

export async function upsertMark(
  studentId: string,
  subject: string,
  term: string,
  score: number,
  year: string
): Promise<void> {
  const { error } = await supabase
    .from('marks')
    .upsert(
      { student_id: studentId, subject, term, score, academic_year: year },
      { onConflict: 'student_id,subject,term,academic_year' }
    );
  if (error) throw error;
}
