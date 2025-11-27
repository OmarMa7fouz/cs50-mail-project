from django.test import TestCase, Client
from django.contrib.auth.models import User
from .models import Email


class MailFlowTests(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user(username='alice@example.com', email='alice@example.com', password='pass')
        self.bob = User.objects.create_user(username='bob@example.com', email='bob@example.com', password='pass')
        self.client = Client()

    def test_send_and_fetch(self):
        # Login as Alice
        self.client.post('/login', { 'username': 'alice@example.com', 'password': 'pass' })

        # Send email to Bob
        resp = self.client.post('/emails', data={
            'recipients': 'bob@example.com',
            'subject': 'Hello',
            'body': 'Hi Bob'
        }, content_type='application/json')
        self.assertEqual(resp.status_code, 201)

        # Bob logs in and sees inbox
        self.client.get('/logout')
        self.client.post('/login', { 'username': 'bob@example.com', 'password': 'pass' })
        resp = self.client.get('/emails/inbox')
        self.assertEqual(resp.status_code, 200)
        emails = resp.json()
        self.assertEqual(len(emails), 1)
        self.assertEqual(emails[0]['subject'], 'Hello')


