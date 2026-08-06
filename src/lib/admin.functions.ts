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
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const row = {
      category_name: data.category_name,
      questions_to_display: data.questions_to_display,
    };
    const { error } = data.id
      ? await supabaseAdmin.from("categories").update(row).eq("id", data.id)
      : await supabaseAdmin.from("categories").insert(row);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteCategory = createServerFn({ method: "POST" })
  .inputValidator((data) => tokenSchema.extend({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(data.token);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("categories").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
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
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const row = {
      question_text: data.question_text,
      answer_text: data.answer_text,
      category_id: data.category_id,
    };
    const { error } = data.id
      ? await supabaseAdmin.from("questions").update(row).eq("id", data.id)
      : await supabaseAdmin.from("questions").insert(row);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteQuestion = createServerFn({ method: "POST" })
  .inputValidator((data) => tokenSchema.extend({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(data.token);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("questions").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteAll = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    tokenSchema.extend({ scope: z.enum(["questions", "everything"]) }).parse(data),
  )
  .handler(async ({ data }) => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(data.token);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const qErr = (
      await supabaseAdmin.from("questions").delete().not("id", "is", null)
    ).error;
    if (qErr) throw new Error(qErr.message);
    if (data.scope === "everything") {
      const cErr = (
        await supabaseAdmin.from("categories").delete().not("id", "is", null)
      ).error;
      if (cErr) throw new Error(cErr.message);
    }
    return { ok: true };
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
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: existing, error: catErr } = await supabaseAdmin
      .from("categories")
      .select("id, category_name");
    if (catErr) throw new Error(catErr.message);

    const byName = new Map<string, string>();
    (existing ?? []).forEach((c) => byName.set(c.category_name.trim().toLowerCase(), c.id));

    const toCreate = data.newCategories.filter((c) => !byName.has(c.name.trim().toLowerCase()));
    if (toCreate.length) {
      const { data: created, error } = await supabaseAdmin
        .from("categories")
        .insert(
          toCreate.map((c) => ({
            category_name: c.name.trim(),
            questions_to_display: c.questions_to_display,
          })),
        )
        .select("id, category_name");
      if (error) throw new Error(error.message);
      (created ?? []).forEach((c) => byName.set(c.category_name.trim().toLowerCase(), c.id));
    }

    const rows = data.rows
      .map((r) => {
        const categoryId = byName.get(r.category.trim().toLowerCase());
        if (!categoryId) return null;
        return {
          question_text: r.question.trim(),
          answer_text: r.answer.trim(),
          category_id: categoryId,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    if (rows.length) {
      const { error } = await supabaseAdmin.from("questions").insert(rows);
      if (error) throw new Error(error.message);
    }

    return { inserted: rows.length, skipped: data.rows.length - rows.length, created: toCreate.length };
  });

