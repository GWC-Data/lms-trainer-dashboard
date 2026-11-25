"use client";
import { useAppSelector } from '@/store/hooks';
import ResourceWorkspace from './ResourceWorkspace';
import AttendanceRegister from './AttendanceRegister';
export default function AttendancePage() {
  const permissions = useAppSelector(state=>state.auth.user?.permissions ?? []);
  return <div className="space-y-5"><ResourceWorkspace initial="sessions" />{permissions.includes('attendance:read') && <AttendanceRegister canMark={permissions.includes('attendance:create')} />}</div>;
}
