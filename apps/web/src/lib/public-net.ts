import "server-only";

import { lookup } from "node:dns";
import { Agent } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";

/**
 * People type their own S3 endpoint, and this server connects to it. These rules keep
 * that from reaching anything private: this machine, the local network, or a cloud
 * provider's metadata service.
 */
const PRIVATE = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) PRIVATE.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [["::", 127], ["64:ff9b::", 96], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]] as const) PRIVATE.addSubnet(net, bits, "ipv6");

export function isPrivateAddress(address: string) {
  // ::ffff:10.0.0.1 is 10.0.0.1 in IPv6 clothing.
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1];
  if (mapped) return PRIVATE.check(mapped, "ipv4");
  if (/^::ffff:/i.test(address)) return true;
  return PRIVATE.check(address, isIP(address) === 6 ? "ipv6" : "ipv4");
}

/** Checked at the moment of connecting, so a name can't resolve to one address for us and another for the socket. */
const publicLookup: LookupFunction = (hostname, options, done) => {
  lookup(hostname, { ...options, all: true }, (err, found) => {
    if (err) return done(err, "", 0);
    if (!found.length || found.some((a) => isPrivateAddress(a.address))) {
      return done(Object.assign(new Error("That address is on a private network."), { code: "PRIVATE_ADDRESS" }), "", 0);
    }
    if (options.all) return done(null, found);
    done(null, found[0]!.address, found[0]!.family);
  });
};

export const publicHttpsAgent = new Agent({ lookup: publicLookup, keepAlive: true });

/** Local tests only: lets a stand-in on this machine play S3. Never in production. */
export const allowPrivateStorage = () => process.env.NODE_ENV !== "production" && process.env.STORAGE_ALLOW_PRIVATE === "1";

/** A clean https origin with a real host name, or null. An IP address would skip the lookup above, so it's refused. */
export function publicHttpsOrigin(input: string) {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (allowPrivateStorage()) return url.origin;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (url.protocol !== "https:" || url.username || url.password || isIP(host) || !host.includes(".")) return null;
  if (url.pathname !== "/" || url.search || url.hash) return null;
  return url.origin;
}
