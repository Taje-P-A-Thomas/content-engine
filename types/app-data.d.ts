// The content engine's briefs, pieces and history (server.js). Global names for the JSDoc comments;
// only used by the type check (npm run typecheck).

/** What the business wants written about (cleanBrief() in server.js). */
interface Brief {
  business: string;
  offer: string;
  audience: string;
  goal: string;
  voice: string;
  location: string;
  contact: string;
  extra: string;
}

/** One piece of copy for one platform, as Claude writes it (packTool in server.js). */
interface ContentPiece {
  platform: string;
  title: string;
  body: string;
  hashtags: string[];
  cta: string;
  image_idea: string;
}

/** A piece with its platform label and character-limit checks. */
interface CheckedPiece extends ContentPiece {
  label: string;
  chars: number;
  limit: number | null;
  over_limit: boolean;
  title_over_limit: boolean;
}

/** One day of a 7-day calendar (calendarTool in server.js). */
interface CalendarDay {
  day: string;
  platform: string;
  format: string;
  hook: string;
  caption: string;
  cta: string;
  best_time: string;
}

/** A content pack or a calendar in the history (db.data.history). */
type HistoryItem =
  | {
      id: string;
      type: 'pack';
      brief: Brief;
      angle: string;
      pieces: CheckedPiece[];
      days?: undefined;
      createdAt: string;
    }
  | {
      id: string;
      type: 'calendar';
      brief: Brief;
      theme: string;
      days: CalendarDay[];
      pieces?: undefined;
      createdAt: string;
    };

/** Everything the content engine saves. */
interface ContentData {
  history: HistoryItem[];
}
