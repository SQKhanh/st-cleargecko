/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment: "Zero circular dependencies allowed anywhere inside src/.",
      from: {},
      to: { circular: true },
    },
    {
      name: "domain-isolation",
      severity: "error",
      comment:
        "src/domain must remain pure TypeScript isolated from React, Next, UI, legacy lib, adapters, services, and app routes.",
      from: { path: "^src/domain" },
      to: {
        path: [
          "^src/(adapters|services|features|components|app|hooks|lib)",
          "node_modules/(react|react-dom|next|lucide-react|qrcode|driver\\.js|@floating-ui)",
        ],
      },
    },
    {
      name: "adapter-isolation",
      severity: "error",
      comment:
        "src/adapters may call external APIs and map DTOs, never import services, UI, or domain scoring logic.",
      from: { path: "^src/adapters" },
      to: {
        path: ["^src/(services|features|components|app|hooks)", "^src/domain/scoring"],
      },
    },
    {
      name: "ui-boundary",
      severity: "error",
      comment:
        "Client features/components/hooks may import domain models & UI libs, never direct server adapters or services.",
      from: { path: "^src/(features|components|hooks)" },
      to: {
        path: ["^src/(adapters|services)"],
      },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default"],
      mainFields: ["module", "main", "types", "typings"],
    },
  },
};
