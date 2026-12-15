# Testing

Jest runs from the repo root with `pnpm test`.

The root config is `jest.config.js`. It uses the `ts-jest` preset and loads the Backend project at `src/backend/jest.config.js`.

Backend tests live next to the code in `__tests__` folders and match `*.test.ts`. The Backend Jest config reads path aliases from `tsconfig.json`, uses `src/backend` as the test root, and resets mocks between tests.

This checkout does not define a separate frontend Jest project. `src/frontend` is not included in the Jest `projects` list.
