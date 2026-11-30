import { IsString, MaxLength } from 'class-validator';

export class ModerationNoteDto {
  @IsString()
  @MaxLength(2000)
  note: string;
}
