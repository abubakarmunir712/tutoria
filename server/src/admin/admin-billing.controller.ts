import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { BillingAdminService } from '../billing/billing-admin.service';
import { AdminGuard } from './admin.guard';
import { StudentsQuery } from './admin.dto';
import {
  AdjustDto,
  ModelDto,
  PackDto,
  PaymentsQuery,
  UpdateBillingSettingsDto,
} from './admin-billing.dto';

@UseGuards(JwtAuthGuard, AdminGuard)
@Controller('admin/billing')
export class AdminBillingController {
  constructor(private readonly billing: BillingAdminService) {}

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
}
