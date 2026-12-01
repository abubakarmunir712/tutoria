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
import { IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { BillingService } from './billing.service';
import { RedeemService } from './redeem.service';
import { returnPage } from './return-page';

class CheckoutDto {
  @IsUUID()
  packId!: string;
}

class RedeemDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  code!: string;
}

@UseGuards(JwtAuthGuard)
@Controller('billing')
export class BillingController {
  constructor(
    private readonly billing: BillingService,
    private readonly redeem: RedeemService,
  ) {}

  /** Turns a redeem code into credits. */
  @Post('redeem')
  redeemCode(@CurrentUser() userId: string, @Body() dto: RedeemDto) {
    return this.redeem.redeem(userId, dto.code);
  }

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
    // On the web, the customer came from the site: offer a way back to their credits there.
    const web = process.env.WEB_BASE_URL?.trim().replace(/\/+$/, '');
    return returnPage(payment, web ? `${web}/app/credits` : undefined);
  }
}
