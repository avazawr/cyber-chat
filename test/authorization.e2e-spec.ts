import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';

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

  const signUp = async (username: string) => {
    const response = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ username, password: 'correct horse battery staple' });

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
});
