export interface SublyEvent<TPayload = unknown> {
  type: string;
  timestamp: number;
  payload: TPayload;
}
