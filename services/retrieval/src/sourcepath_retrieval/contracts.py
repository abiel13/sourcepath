import re
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Health(Contract):
    status: Literal["ok"] = "ok"
    service: Literal["retrieval"] = "retrieval"


class TraceEvent(Contract):
    interaction_id: str = Field(pattern=r"^[a-zA-Z0-9-]{1,128}$")
    sequence: int = Field(ge=1, le=12)
    timestamp: str
    event_type: Literal["handler_entered"]
    handler_id: str = Field(min_length=1, max_length=256)
    path: str = Field(pattern=r"^src/(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_-]+\.[jt]sx$")
    line: int = Field(ge=1, le=100000)
    column: int = Field(ge=1, le=10000)

    @field_validator("timestamp")
    @classmethod
    def validate_timestamp(cls, value: str) -> str:
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z", value):
            raise ValueError("Invalid trace timestamp")
        datetime.fromisoformat(value.replace("Z", "+00:00"))
        return value

    @model_validator(mode="after")
    def validate_step(self) -> "TraceEvent":
        if self.handler_id != f"{self.path}:{self.line}:{self.column}":
            raise ValueError("Trace handler identity does not match source location")
        return self


class RequestEvidence(Contract):
    request_id: str = Field(pattern=r"^[a-f0-9-]{36}$")
    method: Literal["POST", "PUT", "PATCH", "DELETE"]
    stage: Literal["request", "route", "response", "failure"]
    status: int | None = Field(default=None, ge=100, le=599)
    path: str | None = Field(
        default=None,
        pattern=r"^src/app/(?:(?:[A-Za-z0-9_-]+|\[[A-Za-z0-9_-]+\])/)*route\.[jt]s$",
    )
    line: int | None = Field(default=None, ge=1, le=100000)
    column: int | None = Field(default=None, ge=1, le=10000)

    @model_validator(mode="after")
    def validate_stage(self) -> "RequestEvidence":
        source = (self.path, self.line, self.column)
        if self.stage == "route":
            if any(value is None for value in source):
                raise ValueError("Route entry requires a source location")
        elif any(value is not None for value in source):
            raise ValueError("Only route entry carries a source location")
        if (self.stage == "response") != (self.status is not None):
            raise ValueError("Only an HTTP response carries a status")
        return self


class InspectionRequest(Contract):
    project_path: str = Field(min_length=1, max_length=1024)
    interaction_id: str = Field(min_length=1, max_length=128)
    query: str = Field(min_length=1, max_length=1024)
    button_label: str | None = Field(default=None, min_length=1, max_length=100)
    generate_explanation: bool = False
    trace_events: list[TraceEvent] = Field(default_factory=list, max_length=12)
    request_evidence: list[RequestEvidence] = Field(default_factory=list, max_length=24)

    @model_validator(mode="after")
    def validate_trace(self) -> "InspectionRequest":
        if any(event.interaction_id != self.interaction_id for event in self.trace_events):
            raise ValueError("Trace interaction mismatch")
        sequence = [event.sequence for event in self.trace_events]
        if sequence != list(range(1, len(sequence) + 1)):
            raise ValueError("Trace events must be ordered")
        stages: dict[str, set[str]] = {}
        methods: dict[str, str] = {}
        for event in self.request_evidence:
            seen = stages.setdefault(event.request_id, set())
            method = methods.setdefault(event.request_id, event.method)
            if (
                method != event.method
                or event.stage in seen
                or seen.intersection({"response", "failure"})
                or (event.stage == "request") != (not seen)
            ):
                raise ValueError("Invalid request evidence ordering")
            seen.add(event.stage)
        if self.request_evidence and not self.trace_events:
            raise ValueError("Request evidence requires a correlated handler")
        return self

    @field_validator("project_path")
    @classmethod
    def validate_path(cls, value: str) -> str:
        import re

        if (
            "\x00" in value
            or not re.match(r"^(?:[A-Za-z]:[\\/]|/(?!/))", value)
            or ".." in re.split(r"[\\/]+", value)
        ):
            raise ValueError("Expected an absolute local path without parent traversal")
        return value


class ErrorResponse(Contract):
    code: str
    message: str


class CodeMatch(Contract):
    score: float
    path: str
    start_line: int
    end_line: int
    text: str


class InspectionResponse(Contract):
    interaction_id: str
    mathces: list[CodeMatch]
    explanation: str | None
    generation_status: Literal["skipped", "complete", "failed"]
    trace_events: list[TraceEvent]
