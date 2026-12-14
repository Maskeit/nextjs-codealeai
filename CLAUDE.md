# Project to test APIs from different  AI providers
This project will works in docker images.
use prisma for postgresql (not use logic native from postgresql) make easy import data

Read brand.json from the volume /brand and pass the data to the client by props or context

## UI conventions
- Use shadcn ui components Radix ui
- Tailwindcss 4
- Keep components for dark/light modes

## Garbage collector
- If generate /tmp files, delete them after see the results, because I don't need them later