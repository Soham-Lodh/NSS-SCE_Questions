import { createServerFn } from "@tanstack/react-start";

export const getBoardData = createServerFn({ method: "GET" }).handler(async () => {
  const { listBoardData } = await import("@/backend/content.server");
  return listBoardData();
});
