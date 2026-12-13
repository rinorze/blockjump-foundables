import { useNavigate } from "react-router-dom";
import type { Receipt } from "./model";
import paths from "./routes.json";
export { paths };

export function workspaceFor(role?: string) {
  if (!role) return "sign";
  if (role === "citizen") return "portal";
  if (role === "institution") return "issuance";
  return role === "admin" ? "admin" : "dashboard";
}

export function encodeReceipt(receipt: Receipt) {
  return btoa(JSON.stringify(receipt))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

export function pathFor(destination: string) {
  const [name, value] = destination.split("/");
  if (!Object.hasOwn(paths, name)) return paths.home;
  const path = paths[name as keyof typeof paths];
  if (!value) return path.includes(":") ? paths.home : path;
  if (name === "cases" || name === "certificates") {
    const key = value === "active" || value === "latest" ? "view" : "status";
    return path + "?" + new URLSearchParams({ [key]: value });
  }
  if (name === "receipt")
    return paths.receipt.replace(":receipt", encodeURIComponent(value));
  if (!/^\d+$/.test(value)) return paths.home;
  return path.replace(":id", value);
}

export function useGo() {
  const navigate = useNavigate();
  return (destination: string) => navigate(pathFor(destination));
}

// Resolve saved links from the pilot once, before React Router reads the URL.
export function upgradeBookmark() {
  if (location.pathname !== "/" || !location.hash) return;
  const bookmark = location.hash.slice(1);
  let to = bookmark === "status" ? paths.monitor : pathFor(bookmark);
  if (bookmark.startsWith("verify/")) {
    const encoded = bookmark
      .slice(7)
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/, "");
    to = /^[\w-]+$/.test(encoded)
      ? pathFor("receipt/" + encoded)
      : paths.verify;
  }
  if (bookmark.startsWith("accept/")) to = paths.accept;
  history.replaceState(null, "", to);
}
