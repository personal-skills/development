import "reflect-metadata";
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  Module,
  NotFoundException,
  Param,
  Post,
  Query,
  UnauthorizedException,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import crypto from "node:crypto";

interface AuthContext {
  tenantId: string;
  userId: string;
  role: string;
}

interface ItemRecord {
  id: string;
  tenantId: string;
  ownerId: string;
  title: string;
}

const itemsStore: ItemRecord[] = [];

function parseAuth(tenantId?: string, userId?: string, role?: string): AuthContext {
  if (!tenantId?.trim() || !userId?.trim()) {
    throw new UnauthorizedException("Missing tenant or user auth context");
  }
  return {
    tenantId: tenantId.trim(),
    userId: userId.trim(),
    role: (role ?? "member").trim().toLowerCase(),
  };
}

@Controller("api")
class HealthController {
  @Get("health")
  health() {
    return { status: "ok" };
  }
}

@Controller("api/items")
class ItemsController {
  @Get()
  list(
    @Headers("x-tenant-id") tenantId?: string,
    @Headers("x-user-id") userId?: string,
    @Headers("x-role") role?: string,
    @Query("limit") limitRaw?: string,
    @Query("offset") offsetRaw?: string,
  ) {
    const auth = parseAuth(tenantId, userId, role);
    const limit = Math.min(100, Math.max(1, Number(limitRaw ?? 20) || 20));
    const offset = Math.max(0, Number(offsetRaw ?? 0) || 0);
    const scoped = itemsStore.filter((i) => i.tenantId === auth.tenantId);
    return { total: scoped.length, items: scoped.slice(offset, offset + limit) };
  }

  @Post()
  create(
    @Headers("x-tenant-id") tenantId?: string,
    @Headers("x-user-id") userId?: string,
    @Headers("x-role") role?: string,
    @Body() body?: { title?: unknown },
  ) {
    const auth = parseAuth(tenantId, userId, role);
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    if (!title || title.length > 120) {
      throw new BadRequestException("title must be 1..120 characters");
    }
    const item: ItemRecord = {
      id: crypto.randomUUID(),
      tenantId: auth.tenantId,
      ownerId: auth.userId,
      title,
    };
    itemsStore.push(item);
    return item;
  }

  @Delete(":id")
  remove(
    @Param("id") id: string,
    @Headers("x-tenant-id") tenantId?: string,
    @Headers("x-user-id") userId?: string,
    @Headers("x-role") role?: string,
  ) {
    const auth = parseAuth(tenantId, userId, role);
    const idx = itemsStore.findIndex((i) => i.id === id && i.tenantId === auth.tenantId);
    if (idx === -1) {
      throw new NotFoundException("Item not found");
    }
    const item = itemsStore[idx];
    if (item.ownerId !== auth.userId && auth.role !== "admin") {
      throw new ForbiddenException("Forbidden");
    }
    itemsStore.splice(idx, 1);
    return { ok: true };
  }
}

@Module({
  controllers: [HealthController, ItemsController],
})
class AppModule {}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, "127.0.0.1");
}

void bootstrap();
