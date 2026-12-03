import { fileURLToPath } from "node:url";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

const vendorChunks = [
  {
    name: "react",
    test: /[/\\]node_modules[/\\](?:react|react-dom|scheduler)[/\\]/,
  },
  { name: "tanstack", test: /[/\\]node_modules[/\\]@tanstack[/\\]/ },
  { name: "three", test: /[/\\]node_modules[/\\](?:three|@react-three)[/\\]/ },
  { name: "gsap", test: /[/\\]node_modules[/\\](?:gsap|@gsap)[/\\]/ },
];

// Same plugins and chunking as mini-dice's web apps, without Bazel.
export default defineConfig({
  base: "/mini-dice-evol/",
  plugins: [
    tanstackRouter({
      target: "react",
      addExtensions: true,
      autoCodeSplitting: true,
    }),
    react(),
    babel({
      presets: [reactCompilerPreset()],
      exclude: [
        /[/\\]node_modules[/\\]|[/\\]\.vite[/\\]|^\0rolldown\/runtime\.js$/,
      ],
    }),
    tailwindcss(),
  ],
  cacheDir: ".vite",
  build: {
    outDir: "build",
    target: ["es2021", "chrome109", "edge109", "firefox113", "safari15.4"],
    cssTarget: ["chrome109", "edge109", "firefox113", "safari15.4"],
    // three.js is one lazy chunk (~240 KB gzipped), loaded only for 3D tiers.
    chunkSizeWarningLimit: 1000,
    rolldownOptions: { output: { codeSplitting: { groups: vendorChunks } } },
  },
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  // The v1 stop art lives in ../reference and is imported from there.
  server: { fs: { allow: [repoRoot] } },
});
