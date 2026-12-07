export type Msg = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  error?: boolean;
};

let seq = 0;
export const nextId = () => `m${++seq}`;
