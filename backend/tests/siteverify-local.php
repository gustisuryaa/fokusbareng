<?php
function siteverify(string $secret, string $token): ?array
{
    if ($token === 'offline') return null;
    return ['success' => $token !== 'invalid', 'hostname' => '127.0.0.1', 'action' => $token];
}
