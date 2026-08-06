import { MongoClient, type Collection, type Db, type Document, type WithId } from "mongodb";

type BaseCategory = {
  id: string;
  category_name: string;
  questions_to_display: number;
  createdAt: Date;
  updatedAt: Date;
};

type BaseQuestion = {
  id: string;
  question_text: string;
  answer_text: string;
  category_id: string;
  createdAt: Date;
  updatedAt: Date;
};

export type CategoryRecord = Pick<BaseCategory, "id" | "category_name" | "questions_to_display">;
export type QuestionRecord = Pick<
  BaseQuestion,
  "id" | "question_text" | "answer_text" | "category_id"
>;

type Collections = {
  categories: Collection<BaseCategory>;
  questions: Collection<BaseQuestion>;
};

let clientPromise: Promise<MongoClient> | null = null;
let indexesPromise: Promise<void> | null = null;

function getMongoUri() {
  const uri = process.env["MONGODB_URI"];
  if (!uri) {
    throw new Error("Missing MongoDB environment variable: MONGODB_URI");
  }
  return uri;
}

function getMongoDbName() {
  return process.env["MONGODB_DB_NAME"] || "ask_magic_shuffle";
}

async function getClient() {
  if (!clientPromise) {
    clientPromise = new MongoClient(getMongoUri()).connect();
  }
  return clientPromise;
}

async function getDb() {
  const client = await getClient();
  return client.db(getMongoDbName());
}

async function getCollections(): Promise<Collections> {
  const db = await getDb();
  return {
    categories: db.collection<BaseCategory>("categories"),
    questions: db.collection<BaseQuestion>("questions"),
  };
}

async function ensureIndexes() {
  if (!indexesPromise) {
    indexesPromise = (async () => {
      const { categories, questions } = await getCollections();
      await Promise.all([
        categories.createIndex({ id: 1 }, { unique: true }),
        categories.createIndex({ category_name: 1 }, { unique: true }),
        questions.createIndex({ id: 1 }, { unique: true }),
        questions.createIndex({ category_id: 1 }),
      ]);
    })();
  }

  return indexesPromise;
}

function mapCategory(doc: WithId<BaseCategory> | Document): CategoryRecord {
  return {
    id: String(doc.id),
    category_name: String(doc.category_name),
    questions_to_display: Number(doc.questions_to_display ?? 0),
  };
}

function mapQuestion(doc: WithId<BaseQuestion> | Document): QuestionRecord {
  return {
    id: String(doc.id),
    question_text: String(doc.question_text),
    answer_text: String(doc.answer_text),
    category_id: String(doc.category_id),
  };
}

export async function listBoardData() {
  await ensureIndexes();
  const { categories, questions } = await getCollections();
  const [categoryDocs, questionDocs] = await Promise.all([
    categories.find({}, { projection: { _id: 0 } }).sort({ category_name: 1 }).toArray(),
    questions.find({}, { projection: { _id: 0 } }).toArray(),
  ]);

  return {
    categories: categoryDocs.map(mapCategory),
    questions: questionDocs.map(mapQuestion),
  };
}

export async function listAdminData() {
  return listBoardData();
}

export async function saveCategoryRecord(input: {
  id?: string;
  category_name: string;
  questions_to_display: number;
}) {
  await ensureIndexes();
  const { categories } = await getCollections();
  const now = new Date();
  const trimmedName = input.category_name.trim();
  if (!trimmedName) throw new Error("Category name is required");

  if (input.id) {
    const result = await categories.updateOne(
      { id: input.id },
      {
        $set: {
          category_name: trimmedName,
          questions_to_display: input.questions_to_display,
          updatedAt: now,
        },
      },
    );
    if (!result.matchedCount) {
      throw new Error("Category not found");
    }
    return { ok: true };
  }

  const doc: BaseCategory = {
    id: crypto.randomUUID(),
    category_name: trimmedName,
    questions_to_display: input.questions_to_display,
    createdAt: now,
    updatedAt: now,
  };

  await categories.insertOne(doc);
  return { ok: true };
}

export async function deleteCategoryRecord(id: string) {
  await ensureIndexes();
  const { categories } = await getCollections();
  const result = await categories.deleteOne({ id });
  if (!result.deletedCount) {
    throw new Error("Category not found");
  }
  return { ok: true };
}

export async function saveQuestionRecord(input: {
  id?: string;
  question_text: string;
  answer_text: string;
  category_id: string;
}) {
  await ensureIndexes();
  const { questions, categories } = await getCollections();
  const now = new Date();
  const category = await categories.findOne({ id: input.category_id }, { projection: { _id: 0 } });
  if (!category) {
    throw new Error("Selected category does not exist");
  }

  const payload = {
    question_text: input.question_text.trim(),
    answer_text: input.answer_text.trim(),
    category_id: input.category_id,
    updatedAt: now,
  };

  if (input.id) {
    const result = await questions.updateOne({ id: input.id }, { $set: payload });
    if (!result.matchedCount) {
      throw new Error("Question not found");
    }
    return { ok: true };
  }

  const doc: BaseQuestion = {
    id: crypto.randomUUID(),
    question_text: payload.question_text,
    answer_text: payload.answer_text,
    category_id: payload.category_id,
    createdAt: now,
    updatedAt: now,
  };

  await questions.insertOne(doc);
  return { ok: true };
}

export async function deleteQuestionRecord(id: string) {
  await ensureIndexes();
  const { questions } = await getCollections();
  const result = await questions.deleteOne({ id });
  if (!result.deletedCount) {
    throw new Error("Question not found");
  }
  return { ok: true };
}

export async function deleteAllQuestionsRecord() {
  await ensureIndexes();
  const { questions } = await getCollections();
  await questions.deleteMany({});
  return { ok: true };
}

export async function deleteAllContentRecord() {
  await ensureIndexes();
  const { categories, questions } = await getCollections();
  await Promise.all([questions.deleteMany({}), categories.deleteMany({})]);
  return { ok: true };
}

export async function bulkImportRecords(input: {
  rows: Array<{ question: string; answer: string; category: string }>;
  newCategories: Array<{ name: string; questions_to_display: number }>;
}) {
  await ensureIndexes();
  const { categories, questions } = await getCollections();
  const now = new Date();

  const existingCategories = await categories
    .find({}, { projection: { _id: 0 } })
    .toArray();

  const byName = new Map<string, CategoryRecord>();
  existingCategories.map(mapCategory).forEach((category) => {
    byName.set(category.category_name.trim().toLowerCase(), category);
  });

  const created: CategoryRecord[] = [];
  for (const category of input.newCategories) {
    const key = category.name.trim().toLowerCase();
    if (byName.has(key)) continue;
    const doc: BaseCategory = {
      id: crypto.randomUUID(),
      category_name: category.name.trim(),
      questions_to_display: category.questions_to_display,
      createdAt: now,
      updatedAt: now,
    };
    await categories.insertOne(doc);
    const mapped = mapCategory(doc);
    byName.set(key, mapped);
    created.push(mapped);
  }

  const rows = input.rows
    .map((row) => {
      const category = byName.get(row.category.trim().toLowerCase());
      if (!category) return null;
      return {
        id: crypto.randomUUID(),
        question_text: row.question.trim(),
        answer_text: row.answer.trim(),
        category_id: category.id,
        createdAt: now,
        updatedAt: now,
      } satisfies BaseQuestion;
    })
    .filter((row): row is BaseQuestion => Boolean(row));

  if (rows.length) {
    await questions.insertMany(rows);
  }

  return {
    inserted: rows.length,
    skipped: input.rows.length - rows.length,
    created: created.length,
  };
}
