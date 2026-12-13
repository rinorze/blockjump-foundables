from typing import Annotated, Literal
from datetime import date
from pydantic import BaseModel, ConfigDict, Field, StrictBool

Short = Annotated[str, Field(min_length=2, max_length=82)]
Text = Annotated[str, Field(min_length=3, max_length=1500)]
Role = Literal[
    "admin", "civil", "health", "pension", "social", "consular", "citizen", "verifier"
]
Priority = Literal["routine", "high", "urgent"]
Id = Annotated[int, Field(strict=True, gt=0)]
Handle = Annotated[str, Field(pattern=r"^[a-zA-Z0-9._-]{3,40}$")]


class Form(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Credentials(Form):
    model_config = ConfigDict(str_strip_whitespace=False, hide_input_in_errors=True)
    handle: Handle
    password: str = Field(min_length=1, max_length=128)
    code: str | None = Field(default=None, min_length=6, max_length=20)


class Person(Form):
    name: Short
    town: Short


class Organisation(Form):
    name: Short
    role: Role


class Member(Credentials):
    password: str = Field(min_length=12, max_length=128)
    org: Id
    person: Id | None = None


class Access(Form):
    user: Id
    enabled: StrictBool


class NewCase(Form):
    person: Id
    title: Short
    priority: Priority
    owner: Id
    assigned: list[Id] = Field(default_factory=list, max_length=20)


class Change(Form):
    revision: int = Field(ge=0, strict=True)
    action: Literal[
        "officer",
        "assign",
        "priority",
        "note",
        "evidence",
        "appeal",
        "request",
        "issue",
        "renew",
        "correct",
        "revoke",
        "decide",
        "ack",
        "reassess",
        "dismiss",
        "resolve",
        "archive",
        "reopen",
        "share",
        "unshare",
    ]
    body: Text
    org: Id | None = None
    priority: Priority | None = None
    kind: Literal["life", "residence", "civil", "foreign", "notice"] | None = None
    expires: date | None = None
    target: Id | None = None
    review: Id | None = None
    issue: Id | None = None
    ref: str | None = Field(default=None, min_length=3, max_length=40)
    outcome: Literal["retain", "refer", "amend", "withdraw", "defer"] | None = None
    related: Id | None = None
    confirm: StrictBool = False
    sha256: str | None = Field(default=None, pattern=r"^[a-f0-9]{64}$")
    evidence: Id | None = None


class Check(Form):
    entry: Id
    record: dict


class Invite(Form):
    org: Id
    manager: StrictBool = False


class Accept(Credentials):
    password: str = Field(min_length=12, max_length=128)
    token: str = Field(min_length=32, max_length=100)


class PublicCheck(Form):
    tar: str = Field(max_length=100)
    version: int = Field(gt=0, lt=10000000)
    commitment: str = Field(pattern=r"^0x[a-f0-9]{64}$")
