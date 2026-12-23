<?php
// Uso por cron, cada 5 minutos:  php /ruta/al/sitio/recolector/recolector.php
// Opciones: --todo (ignora los intervalos)  --prueba=carpeta (lee archivos locales en vez de internet)
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }
date_default_timezone_set('America/Santiago');
$C = require __DIR__ . '/config.php';
if (is_file(__DIR__ . '/config.local.php')) $C = array_replace($C, require __DIR__ . '/config.local.php');
$DIR = dirname(__DIR__) . '/data';
$op = getopt('', ['todo', 'prueba:', 'salida:']);
if (isset($op['salida'])) $DIR = $op['salida'];
if (!is_dir($DIR) && !mkdir($DIR, 0755, true)) { fwrite(STDERR, "No puedo crear $DIR\n"); exit(1); }
$candado = fopen(sys_get_temp_dir() . '/monitor-mapocho-' . md5($DIR) . '.lock', 'c');
if (!$candado || !flock($candado, LOCK_EX | LOCK_NB)) exit(0);

const MT = 'https://mineriatransparente.cl/data/los-bronces/';
const FICHA = 'https://snifa.sma.gob.cl/MedidaProvisional/Ficha/536';

function bajar(string $url, string $clave): string {
  global $op, $C;
  if (isset($op['prueba'])) { $f = $op['prueba'] . '/' . $clave; if (!is_file($f)) throw new RuntimeException("falta $clave"); return (string)file_get_contents($f); }
  $ch = curl_init($url);
  curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 4, CURLOPT_TIMEOUT => 40, CURLOPT_CONNECTTIMEOUT => 10,
    CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_ENCODING => '', CURLOPT_USERAGENT => 'MonitorMapocho/1.0' . ($C['contacto'] ? " ({$C['contacto']})" : '')]);
  $r = curl_exec($ch); $s = curl_getinfo($ch, CURLINFO_RESPONSE_CODE); $e = curl_error($ch); curl_close($ch);
  if ($r === false || $s !== 200) throw new RuntimeException("$clave: HTTP $s $e");
  return $r;
}
function leer(string $n): ?array { global $DIR; $f = "$DIR/$n.json"; return is_file($f) ? (json_decode((string)file_get_contents($f), true) ?: null) : null; }
function guardar(string $n, array $d): void { global $DIR; $t = "$DIR/$n.json.tmp"; file_put_contents($t, json_encode(['actualizado' => date('c')] + $d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR)); rename($t, "$DIR/$n.json"); }
function toca(string $n, int $min): bool { global $DIR, $op; $f = "$DIR/$n.json"; return isset($op['todo']) || !is_file($f) || time() - filemtime($f) >= $min * 60 - 20; }
function avisar(string $t): void {
  global $C, $op; echo "ALERTA: $t\n"; if (isset($op['prueba'])) return;
  if ($C['alerta_correo']) @mail($C['alerta_correo'], '=?UTF-8?B?' . base64_encode('Río Abajo | Monitor Mapocho') . '?=', $t, "Content-Type: text/plain; charset=UTF-8");
  if ($C['telegram_token'] && $C['telegram_chat']) { $ch = curl_init("https://api.telegram.org/bot{$C['telegram_token']}/sendMessage"); curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 15, CURLOPT_POSTFIELDS => ['chat_id' => $C['telegram_chat'], 'text' => $t]]); curl_exec($ch); curl_close($ch); }
}
function paso(string $n, callable $f): void { try { $f(); echo date('H:i:s') . " $n listo\n"; } catch (Throwable $e) { fwrite(STDERR, date('H:i:s') . " $n falló: {$e->getMessage()}\n"); } }

/* ── Prensa: RSS público de Google News ── */
function prensa(): void {
  $b = [
    ['cl', '("Los Bronces" OR "Anglo American") Mapocho', 'hl=es-419&gl=CL&ceid=CL:es-419'],
    ['ar', '"Anglo American" río Mapocho', 'hl=es-419&gl=AR&ceid=AR:es-419'],
    ['es', '"Anglo American" río Mapocho', 'hl=es&gl=ES&ceid=ES:es'],
    ['en', '"Anglo American" ("Los Bronces" OR Mapocho)', 'hl=en-GB&gl=GB&ceid=GB:en'],
    ['br', '"Anglo American" Chile rio Mapocho', 'hl=pt-BR&gl=BR&ceid=BR:pt-419'],
  ];
  $chile = '/(\.cl$|latercera\.com|emol\.com|cnnchile\.com|elmercurio\.com|ex-ante|df\.cl|biobiochile|cooperativa|radioagricultura|theclinic|interferencia|ladiscusion|elciudadano\.com|soychile|t13\.|chilepaisminero|portalminero\.com|nuevopudahuel|lacuarta\.com)/i';
  $it = []; $ok = 0; $ult = '';
  foreach ($b as [$k, $q, $r]) {
    try { $x = bajar('https://news.google.com/rss/search?q=' . rawurlencode("$q when:14d") . "&$r", "rss-$k.xml"); } catch (Throwable $e) { $ult = $e->getMessage(); continue; }
    libxml_use_internal_errors(true); $s = simplexml_load_string($x, 'SimpleXMLElement', LIBXML_NONET); if (!$s || !isset($s->channel)) continue; $ok++;
    foreach ($s->channel->item as $i) {
      $u = trim((string)$i->link); $f = strtotime((string)$i->pubDate); $m = trim((string)$i->source); $h = (string)parse_url((string)$i->source['url'], PHP_URL_HOST);
      if (!$f || $f > time() + 3600 || !str_starts_with($u, 'https://')) continue;
      $t = trim(html_entity_decode((string)$i->title, ENT_QUOTES | ENT_HTML5, 'UTF-8')); if ($m && str_ends_with($t, " - $m")) $t = substr($t, 0, -strlen(" - $m"));
      $it[$u] ??= ['a' => preg_match($chile, $h) ? 'nac' : 'int', 'f' => date('c', $f), 't' => $t, 'm' => $m ?: $h, 'u' => $u];
    }
    if (!isset($GLOBALS['op']['prueba'])) usleep(600000);
  }
  if (!$ok) throw new RuntimeException("ningún canal respondió. $ult");
  foreach (leer('noticias')['items'] ?? [] as $v) $it[$v['u']] ??= $v;
  usort($it, fn($a, $b) => strcmp($b['f'], $a['f'])); $n = ['nac' => 0, 'int' => 0];
  guardar('noticias', ['items' => array_values(array_filter($it, function ($x) use (&$n) { return ++$n[$x['a']] <= 250; }))]);
}

/* ── Estación DGA, recopilada por Minería Transparente (CC BY 4.0) ── */
function xlsx(string $bin, string $hoja): array {
  $tmp = tempnam(sys_get_temp_dir(), 'mm'); file_put_contents($tmp, $bin); $z = new ZipArchive();
  if ($z->open($tmp) !== true) { unlink($tmp); throw new RuntimeException('el Excel no se pudo abrir'); }
  $xml = fn(string $n) => ($c = $z->getFromName($n)) === false ? null : simplexml_load_string($c, 'SimpleXMLElement', LIBXML_NONET);
  $ss = []; if ($s = $xml('xl/sharedStrings.xml')) foreach ($s->si as $si) { $t = (string)$si->t; foreach ($si->r as $r) $t .= (string)$r->t; $ss[] = $t; }
  $rel = []; foreach ($xml('xl/_rels/workbook.xml.rels')->Relationship as $r) $rel[(string)$r['Id']] = ltrim(preg_replace('#^/?(xl/)?#', '', (string)$r['Target']), '/');
  $ruta = null; foreach ($xml('xl/workbook.xml')->sheets->sheet as $s) if ((string)$s['name'] === $hoja) $ruta = 'xl/' . $rel[(string)$s->attributes('r', true)['id']];
  $o = $ruta ? $xml($ruta) : null; $z->close(); unlink($tmp); if (!$o) throw new RuntimeException("no está la hoja $hoja");
  $f = []; foreach ($o->sheetData->row as $r) { $l = []; foreach ($r->c as $c) { preg_match('/^[A-Z]+/', (string)$c['r'], $m); $k = 0; foreach (str_split($m[0]) as $x) $k = $k * 26 + ord($x) - 64; $t = (string)$c['t']; $l[$k - 1] = $t === 's' ? $ss[(int)$c->v] : ($t === 'inlineStr' ? (string)$c->is->t : (string)$c->v); } $f[] = $l; }
  return $f;
}
function estacion(): void {
  global $C; $h = xlsx(bajar(MT . 'dga/datos_dga_mapocho.xlsx', 'dga.xlsx'), 'Mediciones'); $cab = array_shift($h); $col = [];
  foreach ($cab as $i => $n) foreach (['q' => '/caudal/iu', 'ce' => '/conductividad/iu', 'ph' => '/^ph/iu', 'tu' => '/turbiedad/iu'] as $k => $p) if (preg_match($p, $n)) $col[$k] = $i;
  if (count($col) < 4) throw new RuntimeException('cambiaron las columnas del Excel');
  $out = []; $v = fn($l, $k) => isset($l[$col[$k]]) && is_numeric($l[$col[$k]]) ? (float)$l[$col[$k]] : null;
  foreach ($h as $l) {
    $x = $l[0] ?? ''; $d = is_numeric($x) ? new DateTimeImmutable(gmdate('Y-m-d H:i:s', (int)round(((float)$x - 25569) * 86400))) : (DateTimeImmutable::createFromFormat('d-m-Y H:i', $x) ?: null);
    if (!$d || $d->format('Y-m-d') < '2026-11-24') continue; $out[] = [$d->format('c'), $v($l, 'q'), $v($l, 'ce'), $v($l, 'ph'), $v($l, 'tu')];
  }
  if (count($out) < 100) throw new RuntimeException('muy pocas filas');
  $u = end($out); $antes = leer('estacion'); $a = $antes ? end($antes['filas']) : null; guardar('estacion', ['filas' => $out]);
  if ($a && $u[0] !== $a[0]) { // busca el mínimo entre las lecturas nuevas, no solo la última
    $n = array_filter($out, fn($r) => $r[0] > $a[0] && $r[3] !== null && $r[3] < $C['ph_alerta']);
    if ($n && ($a[3] === null || $a[3] >= $C['ph_alerta'])) { $p = reset($n); avisar("pH {$p[3]} en Los Almendros el {$p[0]}. Puede haber llegado agua ácida al Mapocho. Es un dato preliminar."); }
  }
}

/* ── Metales: reportes a la SMA, ordenados por Minería Transparente ── */
function metales(): void {
  $m = fopen('php://temp', 'r+'); fwrite($m, bajar(MT . 'sma/monitoreo_mut.csv', 'mut.csv')); rewind($m);
  $c = array_flip(fgetcsv($m, null, ',', '"', '') ?: []); foreach (['fecha', 'hora', 'punto', 'parametro', 'valor', 'unidad'] as $k) if (!isset($c[$k])) throw new RuntimeException("falta la columna $k");
  $P = []; while ($l = fgetcsv($m, null, ',', '"', '')) {
    $k = ['Manganeso Disuelto' => 'mn', 'Cobre Total' => 'cu'][$l[$c['parametro']] ?? ''] ?? null; $p = $l[$c['punto']] ?? '';
    if (!$k || !in_array($p, ['SF-VTO', 'SF-PMS', 'SF-AYL', 'RM-LA', 'YL-ASF'], true) || $l[$c['unidad']] !== 'mg/L' || !is_numeric($l[$c['valor']])) continue;
    $t = strtotime($l[$c['fecha']] . ' ' . ($l[$c['hora']] ?: '12:00')); if ($t) $P[$p][$k][] = [date('c', $t), (float)$l[$c['valor']]];
  }
  if (count($P) < 5) throw new RuntimeException('faltan puntos'); guardar('puntos', ['puntos' => $P]);
}

/* ── Expediente público de la SMA ── */
function snifa(): void {
  $h = bajar(FICHA, 'snifa.html'); $d = new DOMDocument(); libxml_use_internal_errors(true); $d->loadHTML('<?xml encoding="UTF-8">' . $h, LIBXML_NONET); $x = new DOMXPath($d); $o = [];
  foreach ($x->query('//a[contains(@href,"General/Descargar/")]') as $a) {
    $u = $a->getAttribute('href'); $u = str_starts_with($u, 'http') ? $u : 'https://snifa.sma.gob.cl/' . ltrim($u, '/'); if (!str_starts_with($u, 'https://snifa.sma.gob.cl/') || isset($o[$u])) continue;
    $f = $a; while ($f && $f->nodeName !== 'tr') $f = $f->parentNode; $cel = []; if ($f) foreach ($x->query('./td', $f) as $td) $cel[] = trim(preg_replace('/\s+/u', ' ', $td->textContent));
    $fe = ''; $n = ''; foreach ($cel as $t) { if (preg_match('/^\d{2}[-\/]\d{2}[-\/]\d{4}$/', $t)) $fe = $t; elseif (!preg_match('/^\d+$/', $t) && mb_strlen($t) > mb_strlen($n)) $n = $t; }
    $o[$u] = ['n' => $n ?: 'Documento', 'f' => $fe, 'u' => $u];
  }
  if (!$o) throw new RuntimeException('no encontré documentos: puede haber cambiado la página');
  $o = array_reverse(array_values($o)); $a = leer('snifa'); guardar('snifa', ['total' => count($o), 'docs' => $o]);
  if ($a && count($o) > $a['total']) avisar('Documento nuevo en el expediente MP-016-2026 de la SMA: ' . $o[0]['n'] . ' ' . $o[0]['u']);
}

if (toca('noticias', (int)$C['minutos_prensa'])) paso('Prensa', 'prensa');
if (toca('estacion', (int)$C['minutos_datos'])) paso('Estación', 'estacion');
if (toca('puntos', (int)$C['minutos_datos'])) paso('Metales', 'metales');
if (toca('snifa', (int)$C['minutos_datos'])) paso('Expediente SMA', 'snifa');
