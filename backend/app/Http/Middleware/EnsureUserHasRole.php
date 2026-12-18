<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureUserHasRole
{
    public function handle(
        Request $request,
        Closure $next,
        string ...$allowedRoles
    ): Response {
        $role = $request->user()?->role;
        $roleName = strtolower(trim((string) ($role?->role_name ?? '')));
        $allowedRoles = array_map(
            static fn (string $allowedRole): string => strtolower(trim($allowedRole)),
            $allowedRoles
        );

        if ($roleName === '' || !\in_array($roleName, $allowedRoles, true)) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        return $next($request);
    }
}
