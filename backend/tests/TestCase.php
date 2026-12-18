<?php

namespace Tests;

use App\Models\RoleModel;
use App\Models\User;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    protected function signInAs(string $roleName): User
    {
        $role = RoleModel::create(['role_name' => $roleName]);
        $user = User::factory()->create(['role_id' => $role->id]);

        $this->actingAs($user);

        return $user;
    }
}
