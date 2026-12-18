"""Only reviewed, in-repository plugins are executable. No directory discovery."""
from dataclasses import dataclass
from importlib import import_module
from typing import Callable, Sequence
from .runtime import defaults_report, defaults_study


@dataclass(frozen=True)
class Plugin:
    id: str
    label: str
    module: str
    aliases: tuple[str, ...] = ()
    prepare: Callable[[list[str]], Sequence[str]] = tuple
    api: int = 1

    def run(self, args):
        return import_module(self.module).cli(list(self.prepare(args)))


REGISTRY = (
    Plugin("report", "观看手账（日／周／月／季／年与定时投递）", "modules.daily", ("daily",), defaults_report),
    Plugin("study", "视频／图文课程总结", "modules.study", (), defaults_study),
    Plugin("github", "GitHub 日报（只读采集、私有生成）", "modules.github_daily"),
)


def routes(plugins=REGISTRY):
    result = {}
    for p in plugins:
        if p.api != 1:
            raise ValueError(f"unsupported plugin API: {p.id}")
        for k in (p.id,*p.aliases):
            if k in result or k in {"doctor","plugins","local-pipeline"}:
                raise ValueError(f"duplicate or reserved plugin route: {k}")
            result[k] = p
    return result
