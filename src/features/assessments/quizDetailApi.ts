import { apiClient } from "@/services/api/apiClient";
import type { Envelope } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";

export async function getQuiz(id: string, signal?: AbortSignal): Promise<Row> {
  const response = await apiClient.get<Envelope<Row>>(`/assessments/${encodeURIComponent(id)}`, { signal });
  return response.data.data;
}
