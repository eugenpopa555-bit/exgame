import { CalendarDays, Code2, FileText, Gamepad2, GraduationCap, Image, Map, Monitor, Music2, Sparkles, Trophy, Video } from 'lucide-react';
import type { ToolId } from '@/lib/exai-tool-intent';
const MARKS = { general: Sparkles, school: GraduationCap, sport: Trophy, computer: Monitor, music: Music2, gaming: Gamepad2, developer: Code2, creative: Image, video: Video, calendar: CalendarDays, maps: Map, document: FileText };
export function ToolMark({ id }: { id: ToolId }) { const Mark = MARKS[id]; return <Mark aria-hidden="true" strokeWidth={1.65} />; }
