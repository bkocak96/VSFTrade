<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes - APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.

<!-- END:nextjs-agent-rules -->

# VSFTrade - Agent Constitution (Template)

- Role rules live in `.agents/skills/role-<role>/SKILL.md` (blank templates, fill in your own).
- Pass work between agents with file pointers (`user-stories/US-XXX.md`), not long messages.
- Do not delete data or change the database schema without the owner's approval.
- Never print or commit secret values.

## Repo Map

Add one line per file, API route and model as your project grows.
