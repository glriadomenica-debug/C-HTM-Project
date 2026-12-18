<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RoleAccessTest extends TestCase
{
    use RefreshDatabase;

    public function test_profile_requires_authentication(): void
    {
        $this->getJson('/api/profile')->assertUnauthorized();
    }

    public function test_profile_is_available_to_each_application_role(): void
    {
        foreach (['superadmin', 'administration', 'manager', 'finance'] as $role) {
            $user = $this->signInAs($role);

            $this->getJson('/api/profile')
                ->assertOk()
                ->assertJsonPath('data.id', $user->id);
        }
    }

    public function test_finance_can_read_deposits_but_administration_cannot(): void
    {
        $this->signInAs('finance');

        $this->getJson('/api/deposits')->assertOk();

        $this->signInAs('administration');

        $this->getJson('/api/deposits')->assertForbidden();
    }

    public function test_finance_can_read_but_cannot_manage_members(): void
    {
        $this->signInAs('finance');

        $this->getJson('/api/members')->assertOk();
        $this->postJson('/api/members', [])->assertForbidden();
    }

    public function test_only_superadmins_and_managers_can_manage_roles(): void
    {
        $this->signInAs('manager');

        $this->getJson('/api/roles')->assertOk();

        $this->signInAs('finance');

        $this->getJson('/api/roles')->assertForbidden();
    }
}
