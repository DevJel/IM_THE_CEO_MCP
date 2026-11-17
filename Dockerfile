FROM node:20-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
COPY organization ./organization
COPY executive ./executive
COPY departments ./departments
COPY skills ./skills
COPY policies ./policies
COPY reports ./reports
COPY branding ./branding
COPY approvals ./approvals
COPY workflows ./workflows
COPY tools ./tools
COPY prompts ./prompts
COPY scripts ./scripts

RUN npm run build

FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV LOG_LEVEL=info

RUN addgroup -g 1001 -S imtheceomcp && adduser -S imtheceomcp -u 1001

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/organization ./organization
COPY --from=builder /app/executive ./executive
COPY --from=builder /app/departments ./departments
COPY --from=builder /app/skills ./skills
COPY --from=builder /app/policies ./policies
COPY --from=builder /app/reports ./reports
COPY --from=builder /app/branding ./branding
COPY --from=builder /app/approvals ./approvals
COPY --from=builder /app/workflows ./workflows
COPY --from=builder /app/tools ./tools
COPY --from=builder /app/prompts ./prompts
COPY --from=builder /app/scripts ./scripts

RUN mkdir -p data/memory logs && chown -R imtheceomcp:imtheceomcp /app

USER imtheceomcp

# Default: run MCP server on stdio
CMD ["node", "dist/server/index.js"]
