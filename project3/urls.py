from django.urls import path
from . import views

urlpatterns = [
    path("", views.index, name="index"),

    # Auth
    path("login", views.login_view, name="login"),
    path("logout", views.logout_view, name="logout"),
    path("register", views.register, name="register"),
    path("profile", views.profile_view, name="profile"),

    # API
    path("emails/<str:mailbox>", views.mailbox, name="mailbox"),
    path("emails", views.send_email, name="send_email"),
    path("emails/<int:email_id>", views.update_email, name="email_detail"),
]

