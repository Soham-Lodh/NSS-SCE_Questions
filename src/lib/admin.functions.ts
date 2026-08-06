import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const tokenSchema = z.object({ token: z.string() });

export const adminLogin = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    z.object({ username: z.string().min(1), password: z.string().min(1) }).parse(data),
  )
  .handler(async ({ data }) => {
    const { checkCredentials, createAdminToken } = await import("./admin.server");
    if (!(await checkCredentials(data.username, data.password))) {
      throw new Error("Invalid username or password");
    }
    return { token: await createAdminToken() };
  });

export const adminVerify = createServerFn({ method: "POST" })
  .inputValidator((data) => tokenSchema.parse(data))
  .handler(async ({ data }) => {
    const { isValidAdminToken } = await import("./admin.server");
    return { valid: await isValidAdminToken(data.token) };
  });

export const loadAdminData = createServerFn({ method: "POST" })
  .inputValidator((data) => tokenSchema.parse(data))
  .handler(async ({ data }) => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(data.token);
    const { listAdminData } = await import("@/backend/content.server");
    return listAdminData();
  });

export const saveCategory = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    z
      .object({
        token: z.string(),
        id: z.string().uuid().optional(),
        category_name: z.string().min(1),
        questions_to_display: z.number().int().positive(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(data.token);
    const { saveCategoryRecord } = await import("@/backend/content.server");
    return saveCategoryRecord({
      id: data.id,
      category_name: data.category_name,
      questions_to_display: data.questions_to_display,
    });
  });

export const deleteCategory = createServerFn({ method: "POST" })
  .inputValidator((data) => tokenSchema.extend({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(data.token);
    const { deleteCategoryRecord } = await import("@/backend/content.server");
    return deleteCategoryRecord(data.id);
  });

export const saveQuestion = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    z
      .object({
        token: z.string(),
        id: z.string().uuid().optional(),
        question_text: z.string().min(1),
        answer_text: z.string().min(1),
        category_id: z.string().uuid(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(data.token);
    const { saveQuestionRecord } = await import("@/backend/content.server");
    return saveQuestionRecord({
      id: data.id,
      question_text: data.question_text,
      answer_text: data.answer_text,
      category_id: data.category_id,
    });
  });

export const deleteQuestion = createServerFn({ method: "POST" })
  .inputValidator((data) => tokenSchema.extend({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(data.token);
    const { deleteQuestionRecord } = await import("@/backend/content.server");
    return deleteQuestionRecord(data.id);
  });

export const deleteAll = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    tokenSchema.extend({ scope: z.enum(["questions", "everything"]) }).parse(data),
  )
  .handler(async ({ data }) => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(data.token);
    const { deleteAllContentRecord, deleteAllQuestionsRecord } = await import(
      "@/backend/content.server"
    );
    if (data.scope === "everything") {
      return deleteAllContentRecord();
    }
    return deleteAllQuestionsRecord();
  });

export const bulkImport = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    z
      .object({
        token: z.string(),
        rows: z
          .array(
            z.object({
              question: z.string().min(1),
              answer: z.string().min(1),
              category: z.string().min(1),
            }),
          )
          .min(1)
          .max(5000),
        newCategories: z.array(
          z.object({ name: z.string().min(1), questions_to_display: z.number().int().positive() }),
        ),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(data.token);
    const { bulkImportRecords } = await import("@/backend/content.server");
    return bulkImportRecords({
      rows: data.rows,
      newCategories: data.newCategories,
    });
  });

