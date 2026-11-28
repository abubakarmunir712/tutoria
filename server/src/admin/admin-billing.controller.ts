import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { BillingAdminService } from '../billing/billing-admin.service';
import { RedeemService } from '../billing/redeem.service';
import { AdminGuard } from './admin.guard';
import { StudentsQuery } from './admin.dto';
import {
  AdjustDto,
  CodeActiveDto,
  CodesQuery,
  GenerateCodesDto,
  ImportCodesDto,
  ModelDto,
  PackDto,
  PaymentsQuery,
  UpdateBillingSettingsDto,
} from './admin-billing.dto';

@UseGuards(JwtAuthGuard, AdminGuard)
@Controller('admin/billing')
export class AdminBillingController {
  constructor(
    private readonly billing: BillingAdminService,
    private readonly codes: RedeemService,
  ) {}

  @Get()
  overview() {
    return this.billing.overview();
  }

  @Put('settings')
  settings(@Body() dto: UpdateBillingSettingsDto) {
    return this.billing.setSettings(dto);
  }

  @Post('models')
  createModel(@Body() dto: ModelDto) {
    return this.billing.createModel(dto);
  }

  @Put('models/:id')
  updateModel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ModelDto) {
    return this.billing.updateModel(id, dto);
  }

  @Post('models/:id/confirm')
  confirmModel(@Param('id', ParseUUIDPipe) id: string) {
    return this.billing.confirmModel(id);
  }

  @Post('packs')
  createPack(@Body() dto: PackDto) {
    return this.billing.createPack(dto);
  }

  @Put('packs/:id')
  updatePack(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PackDto) {
    return this.billing.updatePack(id, dto);
  }

  @Delete('packs/:id')
  deletePack(@Param('id', ParseUUIDPipe) id: string) {
    return this.billing.deletePack(id);
  }

  @Get('payments')
  payments(@Query() q: PaymentsQuery) {
    return this.billing.payments(q.status, q.take, q.skip);
  }

  @Get('accounts')
  accounts(@Query() q: StudentsQuery) {
    return this.billing.accounts(q.search, q.take, q.skip);
  }

  @Get('accounts/:id')
  account(@Param('id', ParseUUIDPipe) id: string) {
    return this.billing.account(id);
  }

  @Post('accounts/:id/credits')
  adjust(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AdjustDto) {
    return this.billing.adjust(id, dto.credits, dto.note);
  }

  /** Give launch credits to every account that has never had any. */
  @Post('grant-newcomers')
  grant(@Body() dto: AdjustDto) {
    return this.billing.grantToNewcomers(dto.credits, dto.note);
  }

  // --- Redeem codes

  @Get('codes')
  listCodes(@Query() q: CodesQuery) {
    return this.codes.list(q);
  }

  /** Bulk import: one `CODE,credits[,uses]` per line. */
  @Post('codes/import')
  importCodes(@Body() dto: ImportCodesDto) {
    return this.codes.import({
      text: dto.text,
      batch: dto.batch,
      maxUses: dto.maxUses,
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
    });
  }

  @Post('codes/generate')
  generateCodes(@Body() dto: GenerateCodesDto) {
    return this.codes.generate({
      ...dto,
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
    });
  }

  @Patch('codes/:id')
  setCodeActive(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CodeActiveDto,
  ) {
    return this.codes.setActive(id, dto.active);
  }

  @Delete('codes/:id')
  deleteCode(@Param('id', ParseUUIDPipe) id: string) {
    return this.codes.remove(id);
  }
}
