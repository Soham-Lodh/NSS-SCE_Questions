export type Category = {
  id: string;
  category_name: string;
  questions_to_display: number;
};

export type Question = {
  id: string;
  question_text: string;
  answer_text: string;
  category_id: string;
};

export type CategoryDeck = {
  categoryId: string;
  categoryName: string;
  questions: Question[];
};

export type Session = {
  index: number;
  elapsedMs: number;
  runningSince: number | null;
};

export type SessionMap = Record<string, Session>;
