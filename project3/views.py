from django.contrib.auth.decorators import login_required
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.db import IntegrityError
from django.http import JsonResponse, HttpResponseBadRequest
from django.shortcuts import render, redirect
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
import json

from .models import Email, Profile


@login_required(login_url='/login')
def index(request):
    return render(request, "mail/inbox.html")


def login_view(request):
    if request.method == "POST":
        username = request.POST.get("username")
        password = request.POST.get("password")
        user = authenticate(request, username=username, password=password)
        if user is not None:
            login(request, user)
            return redirect("index")
        return render(request, "mail/login.html", {"message": "Invalid credentials."})
    return render(request, "mail/login.html")


def logout_view(request):
    logout(request)
    return redirect("login")


def register(request):
    if request.method == "POST":
        email = request.POST.get("email").lower()
        username = email
        password = request.POST.get("password")
        confirmation = request.POST.get("confirmation")
        if password != confirmation:
            return render(request, "mail/register.html", {"message": "Passwords must match."})
        try:
            user = User.objects.create_user(username=username, email=email, password=password)
            user.save()
        except IntegrityError:
            return render(request, "mail/register.html", {"message": "Email already taken."})
        # Create profile on first register
        Profile.objects.create(user=user)
        login(request, user)
        return redirect("index")
    return render(request, "mail/register.html")


@login_required(login_url='/login')
def profile_view(request):
    profile, _ = Profile.objects.get_or_create(user=request.user)
    if request.method == 'POST':
        profile.display_name = request.POST.get('display_name', '').strip()
        if 'avatar' in request.FILES:
            profile.avatar = request.FILES['avatar']
        profile.save()
        return redirect('profile')
    return render(request, 'mail/profile.html', { 'profile': profile })


@login_required(login_url='/login')
def mailbox(request, mailbox):
    user = request.user
    if mailbox == 'inbox':
        emails = Email.objects.filter(recipients=user)
    elif mailbox == 'sent':
        emails = Email.objects.filter(sender=user)
    elif mailbox == 'archive':
        emails = Email.objects.filter(recipients=user, archived_by=user)
    else:
        return JsonResponse({"error": "Invalid mailbox."}, status=400)

    def serialize(email: Email):
        return {
            "id": email.id,
            "sender": email.sender.email or email.sender.username,
            "recipients": [u.email or u.username for u in email.recipients.all()],
            "subject": email.subject,
            "body": email.body,
            "timestamp": email.timestamp.strftime('%b %e %Y, %I:%M %p'),
            "read": user in email.read_by.all(),
            "archived": user in email.archived_by.all(),
        }

    return JsonResponse([serialize(e) for e in emails], safe=False)


@login_required(login_url='/login')
def get_email(request, email_id):
    user = request.user
    try:
        email = Email.objects.get(pk=email_id)
    except Email.DoesNotExist:
        return JsonResponse({"error": "Email not found."}, status=404)

    if email.sender != user and user not in email.recipients.all():
        return JsonResponse({"error": "Email not found."}, status=404)

    return JsonResponse({
        "id": email.id,
        "sender": email.sender.email or email.sender.username,
        "recipients": [u.email or u.username for u in email.recipients.all()],
        "subject": email.subject,
        "body": email.body,
        "timestamp": email.timestamp.strftime('%b %e %Y, %I:%M %p'),
        "read": user in email.read_by.all(),
        "archived": user in email.archived_by.all(),
    })


@csrf_exempt
@login_required(login_url='/login')
@require_http_methods(["POST"])
def send_email(request):
    user = request.user
    try:
        data = json.loads(request.body.decode('utf-8'))
    except Exception:
        return HttpResponseBadRequest("Invalid JSON")

    recipients_raw = (data.get('recipients') or '').strip()
    if not recipients_raw:
        return JsonResponse({"error": "At least one recipient required."}, status=400)

    recipient_emails = [r.strip().lower() for r in recipients_raw.split(',') if r.strip()]
    recipients = list(User.objects.filter(username__in=recipient_emails))
    if len(recipients) != len(recipient_emails):
        missing = set(recipient_emails) - set(u.username for u in recipients)
        return JsonResponse({"error": f"User with email {', '.join(sorted(missing))} does not exist."}, status=400)

    email = Email.objects.create(
        sender=user,
        subject=(data.get('subject') or '').strip(),
        body=(data.get('body') or ''),
    )
    email.recipients.set(recipients)
    email.save()

    return JsonResponse({"message": "Email sent successfully."}, status=201)


@csrf_exempt
@login_required(login_url='/login')
@require_http_methods(["GET", "PUT"])
def update_email(request, email_id):
    user = request.user
    try:
        email = Email.objects.get(pk=email_id)
    except Email.DoesNotExist:
        return JsonResponse({"error": "Email not found."}, status=404)

    # Access control
    if email.sender != user and user not in email.recipients.all():
        return JsonResponse({"error": "Email not found."}, status=404)

    if request.method == "GET":
        return JsonResponse({
            "id": email.id,
            "sender": email.sender.email or email.sender.username,
            "recipients": [u.email or u.username for u in email.recipients.all()],
            "subject": email.subject,
            "body": email.body,
            "timestamp": email.timestamp.strftime('%b %e %Y, %I:%M %p'),
            "read": user in email.read_by.all(),
            "archived": user in email.archived_by.all(),
        })

    try:
        data = json.loads(request.body.decode('utf-8'))
    except Exception:
        return HttpResponseBadRequest("Invalid JSON")

    if 'read' in data:
        if data['read']:
            email.read_by.add(user)
        else:
            email.read_by.remove(user)

    if 'archived' in data:
        if data['archived']:
            email.archived_by.add(user)
        else:
            email.archived_by.remove(user)

    return JsonResponse({"message": "Updated."})



