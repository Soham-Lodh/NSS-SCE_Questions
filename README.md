# NSS SCE Q&A Hub

A premium panelist question board for NSS SCE with a protected admin panel, MongoDB-backed content, live per-question countdowns, category switching, and a polished presentation-first UI.

## What It Does

- Public board for panelists to move across categories in any order
- Category timers pause when you switch away and resume when you return
- Default timer is `2m 30s`
- Custom timer input for any duration above the minimum
- Question progress header showing current question and total for the active category
- Countdown badge on each category card
- Admin panel for adding categories and questions
- Custom favicon and logo using `/public/NSS-Logo.webp`
- Built-in 404 not found page

## Tech Stack

- TanStack Start
- React
- MongoDB
- TypeScript
- Tailwind CSS

## Environment Variables

Create a local `.env` file with:

```env
MONGODB_URI=your-mongodb-connection-string
MONGODB_DB_NAME=ask_magic_shuffle
ADMIN_USERNAME=your-admin-username
ADMIN_PASSWORD=your-admin-password
```

## Local Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
```

## Data Model

- `categories`
  - `id`
  - `category_name`
  - `questions_to_display`
  - `created_at`
- `questions`
  - `id`
  - `question_text`
  - `answer_text`
  - `category_id`
  - `created_at`

## Notes

- Content is served through server functions backed by MongoDB.
- The public board pauses the active category timer when switching categories.
- The admin experience is protected by credentials from environment variables.
