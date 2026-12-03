import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ChallengeAnswerDto, StartChallengeDto } from './dto';
import { ChallengeService } from './challenge.service';

/** Tutoria Challenge: ten multiple-choice questions, answered one at a time. */
@UseGuards(JwtAuthGuard)
@Controller('challenge')
export class ChallengeController {
  constructor(private readonly challenge: ChallengeService) {}

  @Post()
  start(@CurrentUser() userId: string, @Body() dto: StartChallengeDto) {
    return this.challenge.start(userId, dto);
  }

  @Get(':id')
  get(@CurrentUser() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.challenge.get(userId, id);
  }

  @Post(':id/answer')
  answer(
    @CurrentUser() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChallengeAnswerDto,
  ) {
    return this.challenge.answer(userId, id, dto.pick);
  }
}
