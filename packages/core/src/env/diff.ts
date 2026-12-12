import { sha256Hex } from "../crypto/vault.js";
import { redactEnvValue } from "../security/redactor.js";

export interface EnvRecord {
  key: string;
  value: string;
}

export interface EnvDiffItem {
  key: string;
  status: "missing_in_target" | "extra_in_target" | "different_value" | "identical";
  sourceRedacted?: string;
  targetRedacted?: string;
}

export interface EnvDiffReport {
  sourceEnv: string;
  targetEnv: string;
  missingInTarget: EnvDiffItem[];
  extraInTarget: EnvDiffItem[];
  differentValues: EnvDiffItem[];
  identicalCount: number;
}

/**
 * Parses a .env file into key/value pairs while preserving multiline quotes simply and ignoring comments.
 */
export function parseEnvContent(content: string): EnvRecord[] {
  const entries = new Map<string, string>();
  const lines = content.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) continue;

    const key = line.slice(0, eqIdx).replace(/^export\s+/, "").trim();
    let value = line.slice(eqIdx + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    }

    if (key) {
      entries.set(key, value);
    }
  }

  return Array.from(entries.entries()).map(([key, value]) => ({ key, value }));
}

/**
 * Compares two environment maps using SHA-256 hashes and redacted previews so secrets are never exposed in diffs.
 */
export function diffEnvironments(
  sourceEnv: string,
  sourceRecords: EnvRecord[],
  targetEnv: string,
  targetRecords: EnvRecord[],
): EnvDiffReport {
  const sourceMap = new Map(sourceRecords.map((r) => [r.key, r.value]));
  const targetMap = new Map(targetRecords.map((r) => [r.key, r.value]));

  const allKeys = new Set([...sourceMap.keys(), ...targetMap.keys()]);
  const missingInTarget: EnvDiffItem[] = [];
  const extraInTarget: EnvDiffItem[] = [];
  const differentValues: EnvDiffItem[] = [];
  let identicalCount = 0;

  for (const key of Array.from(allKeys).sort()) {
    const hasSource = sourceMap.has(key);
    const hasTarget = targetMap.has(key);

    if (hasSource && !hasTarget) {
      missingInTarget.push({
        key,
        status: "missing_in_target",
        sourceRedacted: redactEnvValue(key, sourceMap.get(key)!),
      });
    } else if (!hasSource && hasTarget) {
      extraInTarget.push({
        key,
        status: "extra_in_target",
        targetRedacted: redactEnvValue(key, targetMap.get(key)!),
      });
    } else if (hasSource && hasTarget) {
      const sVal = sourceMap.get(key)!;
      const tVal = targetMap.get(key)!;
      if (sha256Hex(sVal) === sha256Hex(tVal)) {
        identicalCount += 1;
      } else {
        differentValues.push({
          key,
          status: "different_value",
          sourceRedacted: redactEnvValue(key, sVal),
          targetRedacted: redactEnvValue(key, tVal),
        });
      }
    }
  }

  return {
    sourceEnv,
    targetEnv,
    missingInTarget,
    extraInTarget,
    differentValues,
    identicalCount,
  };
}
