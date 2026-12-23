<?php
// Valores por defecto. Este archivo se publica en GitHub: NO pongas aquí tu token ni tu correo.
// Escríbelos en config.local.php (parte copiando config.local.ejemplo.php), que git ignora.
return [
  'contacto'         => '',    // correo que verán los sitios consultados, por cortesía
  'alerta_correo'    => '',    // correo que recibe las alertas
  'telegram_token'   => '',    // token de tu bot
  'telegram_chat'    => '',    // id del chat
  'ph_alerta'        => 6.5,   // avisa cuando el pH baja de este valor
  'minutos_prensa'   => 5,
  'minutos_datos'    => 60,    // estación, metales y expediente SMA
];
