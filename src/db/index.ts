import Dexie, { type Table } from 'dexie'
import type { DailyTask, UserProfile, UserProgress, Word } from '../types'

export class PetDB extends Dexie {
  words!: Table<Word, string>
  progress!: Table<UserProgress, string>
  tasks!: Table<DailyTask, string>
  profile!: Table<UserProfile, number>

  constructor() {
    super('pet-vocab-db')
    this.version(1).stores({
      words: 'id, category, english',
      progress: 'wordId, status, nextReviewAt',
      tasks: 'date',
      profile: '++id',
    })
  }
}

export const db = new PetDB()
