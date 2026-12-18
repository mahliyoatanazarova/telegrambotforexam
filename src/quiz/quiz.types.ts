export interface QuizQuestion {
  question: string;
  choices: string[];
  answerIndex: number;
  explanation?: string;
}

export interface GeneratedQuiz {
  title: string;
  questions: QuizQuestion[];
}
