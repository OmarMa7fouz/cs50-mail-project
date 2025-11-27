from django.db import models
from django.contrib.auth.models import User


class Email(models.Model):
    sender = models.ForeignKey(User, on_delete=models.CASCADE, related_name='emails_sent')
    recipients = models.ManyToManyField(User, related_name='emails_received', blank=True)
    subject = models.CharField(max_length=255, blank=True)
    body = models.TextField(blank=True)
    timestamp = models.DateTimeField(auto_now_add=True)

    # Per-user states
    read_by = models.ManyToManyField(User, related_name='emails_read', blank=True)
    archived_by = models.ManyToManyField(User, related_name='emails_archived', blank=True)

    class Meta:
        ordering = ['-timestamp']

    def __str__(self) -> str:
        return f"Email #{self.pk} from {self.sender.email or self.sender.username}"


class Profile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='profile')
    display_name = models.CharField(max_length=150, blank=True)
    avatar = models.ImageField(upload_to='avatars/', blank=True, null=True)

    def __str__(self) -> str:
        return f"Profile of {self.user.username}"


