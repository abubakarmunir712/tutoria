import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { IsUUID } from 'class-validator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { BillingService } from './billing.service';
import { returnPage } from './return-page';

class CheckoutDto {
  @IsUUID()
  packId!: string;
}

@UseGuards(JwtAuthGuard)
@Controller('billing')
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  /** Balance, recent credit movements and the last 30 days of use. */
  @Get('credits')
  credits(@CurrentUser() userId: string) {
    return this.billing.summary(userId);
  }

  @Get('packs')
  packs() {
    return this.billing.packs();
  }

  @Post('checkout')
  checkout(@CurrentUser() userId: string, @Body() dto: CheckoutDto) {
    return this.billing.checkout(userId, dto.packId);
  }

  @Get('payments')
  payments(@CurrentUser() userId: string) {
    return this.billing.payments(userId);
  }

  @Get('payments/:id')
  payment(
    @CurrentUser() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.billing.payment(userId, id);
  }
}

/** Where theTeller sends the customer after paying. No login: the browser has none. Nothing here
 *  is taken on trust: the transaction is looked up and confirmed with theTeller. */
@Controller('billing')
export class BillingReturnController {
  constructor(private readonly billing: BillingService) {}

  @Get('return')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  async back(@Query('transaction_id') transactionId?: string) {
    const payment = await this.billing.handleReturn(
      typeof transactionId === 'string'
        ? transactionId.slice(0, 20)
        : undefined,
    );
    return returnPage(payment);
  }
}
