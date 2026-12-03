// Turns dist/index.html into a page body for an HTTPS artifact host that adds its own
// <html>/<head> skeleton (title, styles and the module script stay; doctype/html/head/body go).
import { readFileSync, writeFileSync } from 'node:fs';
const html = readFileSync((process.argv[2] || 'dist') + '/index.html', 'utf8');
const head = html.match(/<head>([\s\S]*?)<\/head>/)[1].replace(/<meta charset[^>]*>|<meta name="viewport"[^>]*>/g, '').trim();
const body = html.match(/<body>([\s\S]*?)<\/body>/)[1].trim();
writeFileSync((process.argv[2] || 'dist') + '/artifact.html', `${head}\n${body}\n`);
console.log('dist/artifact.html');
