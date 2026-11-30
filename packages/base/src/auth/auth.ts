import {
  Body, CanActivate, Controller, ExecutionContext, Get, HttpCode, Injectable, Module, Post, UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import { IsUUID } from 'class-validator';
import { DataSource } from 'typeorm';
import { AnySignedIn, AuthUser, CurrentUser, IS_PUBLIC_KEY, MeUser, Public, Role } from '@wb-lending/core';
import { Staff } from '../staff/staff.entity';

export class DemoLoginDto {
  @ApiProperty({ format: 'uuid', description: 'Seeded staff id (demo access, simulated)' })
  @IsUUID()
  userId: string;
}

interface TokenPayload { sub: string; name: string; role: Role }

/** Global guard: every route needs a valid token unless marked @Public(). */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly reflector: Reflector) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [ctx.getHandler(), ctx.getClass()])) {
      return true;
    }
    const req = ctx.switchToHttp().getRequest();
    const header: string | undefined = req.headers?.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    if (!token) throw new UnauthorizedException('Sign in required.');
    try {
      const p = await this.jwt.verifyAsync<TokenPayload>(token);
      req.user = { id: p.sub, name: p.name, role: p.role } satisfies AuthUser;
      return true;
    } catch {
      throw new UnauthorizedException('Access token is invalid or expired.');
    }
  }
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly jwt: JwtService, @InjectDataSource() private readonly ds: DataSource) {}

  /** Demo access (simulated): pick a seeded staff user, no password. */
  @Public()
  @Post('demo-login')
  @HttpCode(200)
  async demoLogin(@Body() dto: DemoLoginDto) {
    const staff = await this.ds.getRepository(Staff).findOneBy({ id: dto.userId });
    // Non-human actors (role SYSTEM, e.g. "Decision engine") can never sign in.
    if (!staff || staff.role === Role.SYSTEM) throw new UnauthorizedException('Unknown demo user.');
    const user: AuthUser = { id: staff.id, name: staff.name, role: staff.role };
    const accessToken = await this.jwt.signAsync({ sub: user.id, name: user.name, role: user.role });
    return { accessToken, user };
  }

  @ApiBearerAuth()
  @AnySignedIn()
  @Get('me')
  async me(@CurrentUser() user: AuthUser): Promise<MeUser | AuthUser> {
    // Borrowers get identity only; module flags drive the staff backoffice navigation.
    if (user.role === Role.BORROWER) return user;
    // Read through this controller's DataSource so AuthModule does not depend on AdminModule.
    const rows: { key: string }[] = await this.ds.query(`SELECT key FROM tenant_module WHERE enabled ORDER BY key`);
    return { ...user, enabledModules: rows.map((r) => r.key) };
  }
}

@Module({
  imports: [
    JwtModule.registerAsync({
      global: true,
      useFactory: () => {
        const secret = process.env.JWT_SECRET;
        if (!secret) throw new Error('JWT_SECRET is not set');
        return { secret, signOptions: { expiresIn: '8h', algorithm: 'HS256' }, verifyOptions: { algorithms: ['HS256'] } };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [JwtAuthGuard],
  exports: [JwtAuthGuard],
})
export class AuthModule {}
