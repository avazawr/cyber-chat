import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { Role, User } from '../src/users/user.entity.js';
import { Repository } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';

describe('Users (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule], // This pulls in the entire application tree
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  const signUp = async (username: string, role: Role = 'member') => {
    const response = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ username, password: 'correct horse battery staple' });

    if (role !== 'member') {
      await app
        .get<Repository<User>>(getRepositoryToken(User))
        .update({ username }, { role });
    }

    return response;
  };

  const signIn = async (username: string) => {
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username, password: 'correct horse battery staple' });
    return response;
  };

  //verifying 403 when another user sends PATCH /threads/:id
  it('verifying 403 when another user sends PATCH /threads/:id', async () => {
    await signUp('Ada');
    const user1 = await signIn('Ada');
    const token1 = user1.body.accessToken;

    await signUp('Bob');
    const user2 = await signIn('Bob');

    const token2 = user2.body.accessToken;

    const response = await request(app.getHttpServer())
      .post('/threads')
      .set('Authorization', `Bearer ${token1}`)
      .send({
        title: 'Hello',
        body: 'My 1nd thread',
      })
      .expect(201);

    const threadResponse = await request(app.getHttpServer())
      .get(`/threads/`)
      .expect(200);

    //Try to delete
    await request(app.getHttpServer())
      .delete(`/threads/${threadResponse.body[0].id}`)
      .set('Authorization', `Bearer ${token2}`)
      .expect(403);

    const threadResponse2 = await request(app.getHttpServer())
      .get(`/threads/`)
      .expect(200);

    expect(threadResponse.body).toEqual(threadResponse2.body);

    // Real delete
    await request(app.getHttpServer())
      .delete(`/threads/${threadResponse.body[0].id}`)
      .set('Authorization', `Bearer ${token1}`)
      .expect(204);

    const threadResponse3 = await request(app.getHttpServer())
      .get(`/threads/`)
      .expect(200);

    expect(threadResponse3.body).toEqual([]);
  });

  //403 when another user deletes a comment
  it('403 when another user deletes a comment', async () => {
    await signUp('Ada');
    const user1 = await signIn('Ada');
    const token1 = user1.body.accessToken;

    await signUp('Bob');
    const user2 = await signIn('Bob');

    const token2 = user2.body.accessToken;

    // Create thread
    const response = await request(app.getHttpServer())
      .post('/threads')
      .set('Authorization', `Bearer ${token1}`)
      .send({
        title: 'Hello',
        body: 'My 1nd thread',
      })
      .expect(201);

    // Create comment
    const threadId = response.body.id;

    const comment = await request(app.getHttpServer())
      .post(`/threads/${threadId}/comments`)
      .set('Authorization', `Bearer ${token1}`)
      .send({
        body: 'My comment',
      })
      .expect(201);

    //Try to delete
    await request(app.getHttpServer())
      .delete(`/comments/${comment.body.id}`)
      .set('Authorization', `Bearer ${token2}`)
      .expect(403);
  });

  //moderator deletes another user’s thread
  it('moderator deletes another user’s thread', async () => {
    await signUp('Ada', 'member');
    const user1 = await signIn('Ada');
    const token1 = user1.body.accessToken;

    await signUp('Bob', 'moderator');
    const user2 = await signIn('Bob');

    const token2 = user2.body.accessToken;

    // Create thread
    const response = await request(app.getHttpServer())
      .post('/threads')
      .set('Authorization', `Bearer ${token1}`)
      .send({
        title: 'Hello',
        body: 'My 1nd thread',
      })
      .expect(201);

    // Create comment
    const threadId = response.body.id;

    //Moderator delete the thread
    await request(app.getHttpServer())
      .delete(`/threads/${threadId}`)
      .set('Authorization', `Bearer ${token1}`)
      .expect(204);
  });

  //regular member calls PUT /threads/:id/moderation-note
  it('regular member calls PUT /threads/:id/moderation-note', async () => {
    await signUp('Ada', 'member');
    const user1 = await signIn('Ada');
    const token1 = user1.body.accessToken;

    await signUp('Bob', 'moderator');
    const user2 = await signIn('Bob');

    const token2 = user2.body.accessToken;

    // Create thread
    const response = await request(app.getHttpServer())
      .post('/threads')
      .set('Authorization', `Bearer ${token1}`)
      .send({
        title: 'Hello',
        body: 'My 1nd thread',
      })
      .expect(201);

    // Create moderation-note
    const threadId = response.body.id;

    //user create note
    await request(app.getHttpServer())
      .put(`/threads/${threadId}/moderation-note`)
      .set('Authorization', `Bearer ${token1}`)
      .send({ note: 'note content' })
      .expect(403);

    //Moderator create note
    await request(app.getHttpServer())
      .put(`/threads/${threadId}/moderation-note`)
      .set('Authorization', `Bearer ${token2}`)
      .send({ note: 'note content' })
      .expect(204);
  });

  //moderator sets a note on a thread and reads it back via GET
  it('moderator sets a note on a thread and reads it back via GET', async () => {
    await signUp('Bob', 'moderator');
    const user2 = await signIn('Bob');

    const token2 = user2.body.accessToken;

    // Create thread
    const response = await request(app.getHttpServer())
      .post('/threads')
      .set('Authorization', `Bearer ${token2}`)
      .send({
        title: 'Hello',
        body: 'My 1nd thread',
      })
      .expect(201);

    // Create moderation-note
    const threadId = response.body.id;

    //Moderator create a note
    await request(app.getHttpServer())
      .put(`/threads/${threadId}/moderation-note`)
      .set('Authorization', `Bearer ${token2}`)
      .send({ note: 'note content' })
      .expect(204);

    //Moderator get the note
    const result = await request(app.getHttpServer())
      .get(`/threads/${threadId}/moderation-note`)
      .set('Authorization', `Bearer ${token2}`)
      .expect(200);

    expect(result.body).toEqual({ note: 'note content' });
  });
});
