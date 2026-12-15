import { createContext, useContext } from 'react';
import type { Attendance } from './types';

export interface YearInfo {
  /** academic year being viewed */
  year: string;
  /** true when viewing an earlier year: entry screens are read-only */
  past: boolean;
  /** attendance of every year (the daily register is keyed by date) */
  allAttendance: Attendance[];
  /** course names managed under Admin > Courses */
  subjects: string[];
}

export const YearContext = createContext<YearInfo>({ year: '', past: false, allAttendance: [], subjects: [] });
export const useYear = () => useContext(YearContext);
