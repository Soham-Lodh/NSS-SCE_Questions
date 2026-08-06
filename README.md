# NSS SCE Q&A Hub

You are building a Question Display & Admin Panel App for NSS SCE panelists. This app has two sections: a public question viewer and a protected admin panel.

Database Schema (Supabase)

Create these tables:

categories table:

id (uuid, primary key)

category_name (text, not null)

questions_to_display (integer, not null) — how many random questions from this category to show on main page

created_at (timestamp)

questions table:

id (uuid, primary key)

question_text (text, not null)

answer_text (text, not null)

category_id (uuid, foreign key to categories, not null)

created_at (timestamp)

No user authentication required for the main page. Admin access is controlled by checking env variables.

Main Page Features

Page Layout:

Header: "NSS SCE" (centered, prominent)

Content area: Display questions dynamically based on categories

Question Display Logic:

On page load, fetch all categories from Supabase

For each category, fetch a random set of questions (quantity = questions_to_display value for that category)

Important: No question repetition. Each page load must show different random questions. Track loaded question IDs in session/state to exclude them on reload.

Combine all fetched questions into a single list

Shuffle this list randomly (randomize order across all categories)

Display each question as a card with:

Question text

Answer text (fully visible, not hidden)

Category name

All questions on one scrollable page

Reload Button:

Large, always visible button at the bottom of the page (e.g., "Load New Questions")

On click: Fetch new random questions (different from current set), shuffle, and refresh display

No rate limiting, no cooldown, always functional

Show loading state while fetching

Design:

Clean, readable layout

Question cards with clear visual separation

Responsive (works on tablet/phone for panelists)

Admin Panel Features

Admin Login:

Simple login page before entering admin panel

Username & password input fields

Check against env variables: ADMIN_USERNAME and ADMIN_PASSWORD

On successful login, set a simple session flag (localStorage or sessionStorage) to "authenticated"

Logout button in admin panel header

If user tries to access admin panel without logging in, redirect to login page

Admin Panel - Main View:

Tab 1: Manage Categories

Table showing all categories with columns: Category Name, Questions Count, Actions

Actions: Edit button, Delete button

"Add New Category" button at top

Tab 2: Manage Questions

Table showing all questions with columns: Question, Answer, Category, Actions

Actions: Edit button, Delete button

"Add New Question" button at top

Filter/dropdown to show questions by category (optional but helpful)

Admin Panel - Category Management:

Add Category Modal:

Input: Category Name (text)

Input: Questions to Display (number, must be > 0)

Save & Cancel buttons

Success message on save

Edit Category Modal:

Pre-fill existing category name and questions count

Update and Cancel buttons

Success message on update

Delete Category:

Confirmation dialog before deleting

Warning: "Deleting this category will not delete associated questions"

Only delete category record

Admin Panel - Question Management:

Add Question Modal:

Input: Question Text (text area, required)

Input: Answer Text (text area, required)

Dropdown: Select Category (required, pulled from categories table)

Save & Cancel buttons

Success message on save

Edit Question Modal:

Pre-fill all fields

Allow editing question, answer, and category reassignment

Update & Cancel buttons

Success message on update

Delete Question:

Confirmation dialog before deleting

Only delete question record

Admin Panel - General:

Header with app title and Logout button

Error messages for failed operations (e.g., "Failed to save category")

Success notifications for completed actions

Responsive design

Technical Requirements

Backend:

Use Supabase PostgreSQL database

Supabase client library (supabase-js) for all database queries

No custom backend API needed; use Supabase client directly

Ensure database schema is created with the tables and columns specified

Frontend:

React with hooks (useState, useEffect)

Fetch questions and categories on main page load

Implement random shuffle using Fisher-Yates or similar algorithm

Implement session-based admin authentication (check localStorage/sessionStorage for auth flag)

Display loading spinners during data fetch

No External APIs:

This is a closed system; no APIs beyond Supabase

Environment Variables:

REACT_APP_SUPABASE_URL (Supabase project URL)

REACT_APP_SUPABASE_ANON_KEY (Supabase anonymous key)

ADMIN_USERNAME (hardcoded admin username)

ADMIN_PASSWORD (hardcoded admin password)

Important Implementation Notes

Question Uniqueness: Use state to track which question IDs have been shown. When reloading, exclude these IDs from the query. If fewer unique questions remain than requested, return all available unique questions.

No Duplicate Questions in Single Load: Ensure each question appears max once per page load.

Shuffle Order: After fetching all random questions across all categories, shuffle the combined list before rendering.

Admin Session: Use localStorage to store a simple auth flag. Clear on logout.

Error Handling: Show user-friendly error messages for database failures.

Performance: Optimize queries to fetch only needed data.

That's it. Paste this into Lovable and it will have everything it needs.

One more thing you're avoiding: The env variables approach means if you lose those .env values or push code to GitHub, you lose admin access or expose credentials. Use Supabase Auth properly next iteration—it takes 10 minutes and prevents this disaster.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/46020d2a-99b9-4765-81d8-79eaf5f563e5).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
