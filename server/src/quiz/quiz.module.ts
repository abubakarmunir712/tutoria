import { Module } from '@nestjs/common';
import { TrackingModule } from '../tracking/tracking.module';
import { ChallengeController } from './challenge.controller';
import { ChallengeService } from './challenge.service';
import { QuizController } from './quiz.controller';
import { QuizMarker } from './quiz-marker.service';
import { QuizService } from './quiz.service';

@Module({
  imports: [TrackingModule],
  controllers: [QuizController, ChallengeController],
  providers: [QuizService, QuizMarker, ChallengeService],
})
export class QuizModule {}
