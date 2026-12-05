import fs from "node:fs";
import path from "node:path";
import { PersonProfileClient } from "@/components/PersonProfileClient";

export function generateStaticParams(): Array<{ id: string }> {
  try {
    const peoplePath = path.join(process.cwd(), "public", "data", "people.json");
    const raw = fs.readFileSync(peoplePath, "utf8");
    const people = JSON.parse(raw) as Array<{ id: string }>;
    return people.map((p) => ({ id: p.id }));
  } catch {
    return [];
  }
}

export default async function PersonPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PersonProfileClient personId={id} />;
}
