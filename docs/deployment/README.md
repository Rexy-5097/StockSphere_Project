# Deployment and CI/CD Operations

Guidelines for building production bundles and running continuous delivery.

## Workflows

- **CI Validation**: Checks formatting, run type-safety tests (`tsc`), and executes unit tests (`vitest`) on every pull request.
- **Production Build**: Compiles web and server into lean runtime Docker images.
- **Host Requirements**: Minimal Node.js 22 server runtime paired with containerized backing databases.
